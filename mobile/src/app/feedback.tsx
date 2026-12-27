import { useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Image } from "expo-image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type LayoutChangeEvent, type ScrollViewInstance } from "react-native";

import { Header } from "@/components/Header";
import { Button, FooterBar, Hint, Input, Label, Row, Section, Switch } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { buildReport, cp, enqueue, LIMITS, recentReports, validate, type DeviceInfo, type FormError, type Kind, type OutboxRow } from "@/lib/feedback";
import { deviceInfo, flush, installId, keepScreenshot, pickScreenshot } from "@/lib/feedback-device";
import { track } from "@/lib/monitoring";
import { makeStyles, radius, type, useTheme, FONT } from "@/theme";

const count = (s: string, max: number) => tr("feedback.count", { n: cp(s), max });

export default function Feedback() {
  const db = useSQLiteContext();
  const { kind: k } = useLocalSearchParams<{ kind?: string }>();
  const kind: Kind = k === "feature" ? "feature" : "problem";
  const styles = useStyles();
  const { name: theme } = useTheme();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [steps, setSteps] = useState("");
  const [email, setEmail] = useState("");
  const [shot, setShot] = useState<string | null>(null);
  const [shotFailed, setShotFailed] = useState(false);
  const [attach, setAttach] = useState(true);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const [error, setError] = useState(false);
  const [result, setResult] = useState<OutboxRow | null>(null);
  const [rows, setRows] = useState<OutboxRow[]>([]);

  const fieldY = useRef<Partial<Record<FormError, number>>>({});
  const offset = useRef(0);
  const place = (name: FormError, e: LayoutChangeEvent) => { fieldY.current[name] = e.nativeEvent.layout.y; };
  // The keyboard shrinks the scroll view; iOS does not bring the focused input back by itself.
  function keepInputVisible() {
    // Android keeps the focus after the keyboard is closed; iOS reports the keyboard only after this layout
    if (Platform.OS === "android" && !Keyboard.isVisible()) return;
    const input = TextInput.State.currentlyFocusedInput();
    const view = scroll.current?.getNativeScrollRef();
    input?.measureInWindow((_x, y, _w, h) =>
      view?.measureInWindow((_sx, top, _sw, height) => {
        const hidden = Math.min(y + h + 12 - (top + height), y - top);
        if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
      }),
    );
  }

  const refresh = useCallback(() => recentReports(db).then(setRows, () => {}), [db]);
  useEffect(() => {
    refresh();
    deviceInfo(db, theme).then(setDevice, () => {});
  }, [db, theme, refresh]);

  const form = { kind, title, body, steps, email };
  const bad: FormError[] = validate(form);
  const show = (e: FormError) => touched && bad.includes(e);

  async function pick() {
    setShotFailed(false);
    try {
      const uri = await pickScreenshot();
      if (uri) setShot(uri);
    } catch {
      setShotFailed(true);
    }
  }

  async function send() {
    setTouched(true);
    Keyboard.dismiss(); // or keepInputVisible would scroll back to the focused input
    // validate() lists the fields top to bottom
    if (bad.length) scroll.current?.scrollTo({ y: fieldY.current[bad[0]] ?? 0, animated: true });
    if (bad.length || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(false);
    try {
      const report = buildReport(form, installId(), attach && device ? device : undefined);
      const id = await enqueue(db, report, shot ? await keepScreenshot(shot) : null);
      track("feedback_sent", { kind });
      await flush(db);
      const row = await db.getFirstAsync<OutboxRow>("SELECT * FROM outbox WHERE id = ?", id);
      setResult(row);
      scroll.current?.scrollTo({ y: 0, animated: true });
      setTitle(""); setBody(""); setSteps(""); setShot(null); setTouched(false);
      refresh();
    } catch {
      setError(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const label = (r: OutboxRow) => (r.status === "failed" ? tr("feedback.failed") : r.code ?? tr("feedback.waiting"));
  const bodyLabel = tr(kind === "problem" ? "feedback.whatHappened" : "feedback.whatWanted");

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Header backTestID="feedback-back" title={tr(kind === "problem" ? "feedback.problemTitle" : "feedback.featureTitle")} />
      <ScrollView ref={scroll} onLayout={keepInputVisible} onContentSizeChange={keepInputVisible} onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {result && (
          <Section testID="feedback-result">
            <Text style={styles.resultText}>{result.code ? tr("feedback.sent", { code: result.code }) : result.status === "failed" ? tr("feedback.failed") : tr("feedback.saved")}</Text>
          </Section>
        )}

        <View style={styles.field} onLayout={(e) => place("title", e)}>
          <Label>{tr("feedback.titleLabel")}</Label>
          <Input testID="feedback-title" accessibilityLabel={tr("feedback.titleLabel")} value={title} onChangeText={setTitle} placeholder={tr(kind === "problem" ? "feedback.titlePlaceholderProblem" : "feedback.titlePlaceholderFeature")} maxLength={LIMITS.title * 2} error={show("title")} />
          {show("title") ? <Hint>{tr("feedback.titleError", { max: LIMITS.title })}</Hint> : <Text style={styles.count}>{count(title, LIMITS.title)}</Text>}
        </View>

        <View style={styles.field} onLayout={(e) => place("body", e)}>
          <Label>{bodyLabel}</Label>
          <Input testID="feedback-body" accessibilityLabel={bodyLabel} value={body} onChangeText={setBody} placeholder={tr(kind === "problem" ? "feedback.bodyPlaceholderProblem" : "feedback.bodyPlaceholderFeature")} multiline error={show("body")} />
          {show("body") ? <Hint>{tr("feedback.bodyError", { max: LIMITS.body })}</Hint> : <Text style={styles.count}>{count(body, LIMITS.body)}</Text>}
        </View>

        {kind === "problem" && (
          <View style={styles.field} onLayout={(e) => place("steps", e)}>
            <Label>{tr("feedback.steps")}</Label>
            <Input testID="feedback-steps" accessibilityLabel={tr("feedback.steps")} value={steps} onChangeText={setSteps} placeholder={tr("feedback.stepsPlaceholder")} multiline error={show("steps")} />
            {show("steps") ? <Hint>{tr("feedback.stepsError", { max: LIMITS.steps })}</Hint> : <Text style={styles.count}>{count(steps, LIMITS.steps)}</Text>}
          </View>
        )}

        <Label>{tr("feedback.screenshot")}</Label>
        {shot ? (
          <View style={styles.shotRow}>
            <Image source={{ uri: shot }} style={styles.thumb} accessibilityLabel={tr("feedback.screenshot")} />
            <Button testID="feedback-shot-remove" variant="soft" label={tr("feedback.removeScreenshot")} accessibilityLabel={tr("feedback.removeScreenshot")} onPress={() => setShot(null)} />
          </View>
        ) : (
          <Button testID="feedback-shot-add" variant="soft" label={tr("feedback.addScreenshot")} accessibilityLabel={tr("feedback.addScreenshot")} onPress={pick} />
        )}
        {shotFailed && <Hint>{tr("feedback.screenshotError")}</Hint>}

        <View style={styles.field} onLayout={(e) => place("email", e)}>
          <Label note={tr("feedback.emailHint")}>{tr("feedback.email")}</Label>
          <Input testID="feedback-email" accessibilityLabel={tr("feedback.email")} value={email} onChangeText={setEmail} placeholder={tr("feedback.emailPlaceholder")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={show("email")} />
          {show("email") && <Hint>{tr("feedback.emailError")}</Hint>}
        </View>

        <Section>
          <Row label={tr("feedback.device")} helper={tr("feedback.deviceHelper")}>
            <Switch testID="feedback-device" accessibilityLabel={tr("feedback.device")} value={attach} onValueChange={setAttach} />
          </Row>
          {attach && device && (
            <Text testID="feedback-device-preview" style={styles.preview}>
              {Object.entries(device).map(([key, v]) => `${key}: ${v}`).join("\n")}
            </Text>
          )}
        </Section>

        {rows.length > 0 && (
          <Section testID="feedback-reports">
            <Text style={styles.sectionTitle}>{tr("feedback.reports")}</Text>
            {rows.map((r) => (
              <View key={r.id} style={styles.report} testID={`feedback-report-${r.id}`}>
                <Text style={styles.reportTitle} numberOfLines={1}>{(JSON.parse(r.payload) as { title: string }).title}</Text>
                <Text style={styles.body}>{label(r)}</Text>
              </View>
            ))}
          </Section>
        )}
      </ScrollView>
      <FooterBar>
        {error && <Hint>{tr("common.saveFailed")}</Hint>}
        <Button testID="feedback-send" label={tr("feedback.send")} accessibilityLabel={tr("feedback.send")} loading={busy} onPress={send} />
      </FooterBar>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 12, paddingTop: 8, paddingBottom: 16 },
  body: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  field: { gap: 12 },
  count: { ...type.caption, color: t.textMuted, textAlign: "right" },
  shotRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  preview: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  resultText: { ...type.bodyMedium, color: t.text },
  sectionTitle: { ...type.bodyMedium, color: t.text },
  report: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6 },
  reportTitle: { ...type.caption, color: t.text, flex: 1 },
}));
