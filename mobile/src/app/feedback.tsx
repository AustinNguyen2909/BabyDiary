import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Image } from "expo-image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Hint, Icon, Input, Label, Row, Switch } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { buildReport, cp, enqueue, LIMITS, recentReports, validate, type DeviceInfo, type FormError, type Kind, type OutboxRow } from "@/lib/feedback";
import { deviceInfo, flush, installId, keepScreenshot, pickScreenshot } from "@/lib/feedback-device";
import { track } from "@/lib/monitoring";
import { makeStyles, radius, type, useTheme, FONT, cardShadow } from "@/theme";

const count = (s: string, max: number) => tr("feedback.count", { n: cp(s), max });

export default function Feedback() {
  const db = useSQLiteContext();
  const { kind: k } = useLocalSearchParams<{ kind?: string }>();
  const kind: Kind = k === "feature" ? "feature" : "problem";
  const { top, bottom } = useSafeAreaInsets();
  const styles = useStyles();
  const { tokens: t, isDark } = useTheme();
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

  const refresh = useCallback(() => recentReports(db).then(setRows, () => {}), [db]);
  useEffect(() => {
    refresh();
    deviceInfo(db, isDark).then(setDevice, () => {});
  }, [db, isDark, refresh]);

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
    <ScrollView ref={scroll} automaticallyAdjustKeyboardInsets style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 40 }]} keyboardShouldPersistTaps="handled">
      <Pressable testID="feedback-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Icon name="chevronLeft" size={20} color={t.text} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>{tr(kind === "problem" ? "feedback.problemTitle" : "feedback.featureTitle")}</Text>

      {result && (
        <View style={[styles.section, styles.result]} testID="feedback-result">
          <Text style={styles.resultText}>{result.code ? tr("feedback.sent", { code: result.code }) : result.status === "failed" ? tr("feedback.failed") : tr("feedback.saved")}</Text>
        </View>
      )}

      <Label>{tr("feedback.titleLabel")}</Label>
      <Input testID="feedback-title" accessibilityLabel={tr("feedback.titleLabel")} value={title} onChangeText={setTitle} maxLength={LIMITS.title * 2} error={show("title")} />
      {show("title") ? <Hint>{tr("feedback.titleError", { max: LIMITS.title })}</Hint> : <Text style={styles.count}>{count(title, LIMITS.title)}</Text>}

      <Label>{bodyLabel}</Label>
      <Input testID="feedback-body" accessibilityLabel={bodyLabel} value={body} onChangeText={setBody} multiline error={show("body")} />
      {show("body") ? <Hint>{tr("feedback.bodyError", { max: LIMITS.body })}</Hint> : <Text style={styles.count}>{count(body, LIMITS.body)}</Text>}

      {kind === "problem" && (
        <>
          <Label>{tr("feedback.steps")}</Label>
          <Input testID="feedback-steps" accessibilityLabel={tr("feedback.steps")} value={steps} onChangeText={setSteps} multiline error={show("steps")} />
          {show("steps") ? <Hint>{tr("feedback.stepsError", { max: LIMITS.steps })}</Hint> : <Text style={styles.count}>{count(steps, LIMITS.steps)}</Text>}
        </>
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

      <Label note={tr("feedback.emailHint")}>{tr("feedback.email")}</Label>
      <Input testID="feedback-email" accessibilityLabel={tr("feedback.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={show("email")} />
      {show("email") && <Hint>{tr("feedback.emailError")}</Hint>}

      <View style={styles.section}>
        <Row label={tr("feedback.device")} helper={tr("feedback.deviceHelper")}>
          <Switch testID="feedback-device" accessibilityLabel={tr("feedback.device")} value={attach} onValueChange={setAttach} />
        </Row>
        {attach && device && (
          <Text testID="feedback-device-preview" style={styles.preview}>
            {Object.entries(device).map(([key, v]) => `${key}: ${v}`).join("\n")}
          </Text>
        )}
      </View>

      {error && <Hint>{tr("common.saveFailed")}</Hint>}
      <Button testID="feedback-send" label={tr("feedback.send")} accessibilityLabel={tr("feedback.send")} accessibilityState={{ disabled: busy }} disabled={busy} onPress={send} style={styles.cta} />

      {rows.length > 0 && (
        <View style={styles.section} testID="feedback-reports">
          <Text style={styles.sectionTitle}>{tr("feedback.reports")}</Text>
          {rows.map((r) => (
            <View key={r.id} style={styles.report} testID={`feedback-report-${r.id}`}>
              <Text style={styles.reportTitle} numberOfLines={1}>{(JSON.parse(r.payload) as { title: string }).title}</Text>
              <Text style={styles.body}>{label(r)}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 12 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  title: { ...type.display, color: t.text, marginBottom: 8 },
  body: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  count: { ...type.caption, color: t.textMuted, textAlign: "right" },
  cta: { marginTop: 12 },
  shotRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  preview: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted, paddingBottom: 12 },
  result: { paddingVertical: 14 },
  resultText: { ...type.bodyMedium, color: t.text },
  sectionTitle: { ...type.bodyMedium, color: t.text, marginTop: 12 },
  report: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6 },
  reportTitle: { ...type.caption, color: t.text, flex: 1 },
  section: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 4, gap: 8, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, ...cardShadow(t) },
}));
