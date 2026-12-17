import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import { Modal, ScrollView, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { Button, Hint, Icon } from "@/components/ui";
import { fmtDate, t as tr } from "@/i18n/device";
import { useBaby } from "@/lib/baby-context";
import { countEntries, type Baby } from "@/lib/db";
import { exportAndShare } from "@/lib/export";
import { pickAndOpenBackup, RestoreError, type OpenedBackup, type RestoreResult } from "@/lib/restore";
import { exportDay, missingDays } from "@/lib/restore-ui";
import { makeStyles, radius, type, useTheme } from "@/theme";

type Step = "idle" | "confirm" | "restoring" | "done";
type Fail = "" | RestoreError["code"] | "other";
const ERRORS = {
  notBackup: "restore.err.notBackup",
  damaged: "restore.err.damaged",
  newer: "restore.err.newer",
  noSpace: "restore.err.noSpace",
  other: "restore.err.other",
} as const;
const longDate = (iso: string) => fmtDate(iso, { year: "numeric", month: "long", day: "numeric" });

/** Button, error hint and modal for "Restore from a backup". `onRestored` runs when the user closes the final step. */
export function RestoreBackup({ onRestored, disabled, onBusyChange, testID, quiet, style }: {
  onRestored: (babies: Baby[]) => void;
  disabled?: boolean; // the screen is busy with something else (an export)
  onBusyChange?: (busy: boolean) => void;
  testID: string;
  quiet?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const db = useSQLiteContext();
  const { baby: current } = useBaby();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const guard = useRef(false);
  const opened = useRef<OpenedBackup | null>(null);
  const act = useRef(false); // sync guard for the confirm actions; released when the flow ends or Export first finishes
  const mounted = useRef(false);
  const restored = useRef<Baby[] | null>(null);
  const [opening, setOpening] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [summary, setSummary] = useState<OpenedBackup["summary"] | null>(null);
  const [phoneEntries, setPhoneEntries] = useState(0);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [error, setError] = useState<Fail>("");
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<[number, number] | null>(null);
  const [exportError, setExportError] = useState<"" | "error" | "noSpace">("");

  const busy = opening || step !== "idle";
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  // close() exactly once: whoever takes the backup out of the ref closes it.
  function closeOpened() {
    const o = opened.current;
    opened.current = null;
    o?.close().catch(() => {});
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      closeOpened();
    };
  }, []);

  function fail(e: unknown) {
    act.current = false;
    closeOpened();
    setStep("idle");
    setError(e instanceof RestoreError ? e.code : "other");
  }

  async function start() {
    if (guard.current || disabled) return;
    guard.current = true;
    setOpening(true);
    setError("");
    try {
      const o = await pickAndOpenBackup();
      if (!o) return;
      if (!mounted.current) {
        o.close().catch(() => {}); // the screen went away while the picker was open: never restore without UI
        return;
      }
      opened.current = o;
      setSummary(o.summary);
      setExportError("");
      if (current) {
        const n = await countEntries(db);
        if (!mounted.current) {
          closeOpened();
          return;
        }
        setPhoneEntries(n);
        setStep("confirm");
      } else {
        await run(o);
      }
    } catch (e) {
      fail(e);
    } finally {
      guard.current = false;
      setOpening(false);
    }
  }

  async function run(o: OpenedBackup) {
    setProgress(null);
    setStep("restoring");
    try {
      const r = await o.restore(db, (done, total) => setProgress([done, total]));
      closeOpened();
      if (!mounted.current) {
        onRestored(r.babies); // the screen is gone, but the restore committed: the app must not keep the old babies
        return;
      }
      restored.current = r.babies;
      setResult(r);
      setStep("done");
    } catch (e) {
      fail(e);
    }
  }

  function cancel() {
    if (act.current) return;
    act.current = true;
    closeOpened();
    setStep("idle");
    act.current = false;
  }

  function replace() {
    const o = opened.current;
    if (act.current || !o) return;
    act.current = true;
    run(o);
  }

  function finish() {
    const b = restored.current;
    restored.current = null;
    act.current = false;
    setStep("idle");
    if (b) onRestored(b);
  }

  async function exportFirst() {
    if (act.current || !opened.current || !current) return; // also after a same-frame Cancel
    act.current = true;
    setExporting(true);
    setExportError("");
    setExportProgress(null);
    try {
      const r = await exportAndShare(db, (done, total) => setExportProgress([done, total]));
      if (r !== "ok") setExportError(r === "noSpace" ? "noSpace" : "error");
    } catch {
      setExportError("error");
    } finally {
      act.current = false;
      setExporting(false);
    }
  }

  const label = opening ? tr("restore.busy") : tr("restore.button");
  const day = summary ? exportDay(summary.exportedAt) : null;
  const exportLabel = !exporting
    ? tr("restore.exportFirst")
    : exportProgress
      ? tr("settings.exportProgress", { n: Math.min(exportProgress[0] + 1, exportProgress[1]), total: exportProgress[1] })
      : tr("settings.exportBusy");
  const miss = result ? missingDays(result.missing) : null;

  return (
    <>
      {!!error && <Hint testID="restore-error">{tr(ERRORS[error])}</Hint>}
      <Button
        testID={testID}
        variant={quiet ? "quiet" : "soft"}
        label={label}
        accessibilityLabel={label}
        accessibilityState={{ disabled: busy || !!disabled, busy: opening }}
        disabled={busy || !!disabled}
        onPress={start}
        style={style}
      />
      <Modal
        transparent
        animationType="fade"
        visible={step !== "idle"}
        onRequestClose={() => (step === "confirm" ? cancel() : step === "done" ? finish() : undefined)}
      >
        <View style={styles.backdrop}>
          <View style={styles.card} testID={step === "confirm" ? "restore-confirm" : undefined}>
            <ScrollView contentContainerStyle={styles.body} bounces={false}>
              {step === "confirm" && summary && (
                <>
                  <View style={styles.tile}><Icon name="alertCircle" size={22} color={t.onSecondarySoft} /></View>
                  <Text accessibilityRole="header" style={styles.title}>{tr("restore.confirmTitle")}</Text>
                  <Text style={styles.strong}>{tr("restore.inBackup")}</Text>
                  <Text style={styles.text}>{tr("restore.baby", { name: summary.babyNames.join(", ") })}</Text>
                  {day && <Text style={styles.text}>{tr("restore.exported", { date: longDate(day) })}</Text>}
                  <Text style={styles.text}>{tr("restore.entries", { n: summary.entries })}</Text>
                  <Text style={styles.text}>{tr("restore.photos", { n: summary.photos })}</Text>
                  <Text style={styles.text}>{tr("restore.voice", { n: summary.audio })}</Text>
                  <Text style={styles.strong}>{tr("restore.onPhone")}</Text>
                  <Text style={styles.text}>{tr("restore.entries", { n: phoneEntries })}</Text>
                  <Text style={styles.text}>{tr("restore.warning")}</Text>
                  {!!exportError && <Hint>{tr(exportError === "noSpace" ? "settings.exportNoSpace" : "settings.exportError")}</Hint>}
                  {phoneEntries > 0 && (
                    <Button testID="restore-export-first" variant="soft" label={exportLabel} accessibilityLabel={exportLabel} accessibilityState={{ disabled: exporting, busy: exporting }} disabled={exporting} onPress={exportFirst} />
                  )}
                  <Button testID="restore-replace" variant="danger" label={tr("restore.replace")} accessibilityLabel={tr("restore.replace")} accessibilityState={{ disabled: exporting }} disabled={exporting} onPress={replace} />
                  <Button testID="restore-cancel" variant="quiet" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} accessibilityState={{ disabled: exporting }} disabled={exporting} onPress={cancel} />
                </>
              )}
              {step === "restoring" && (
                <>
                  <Text accessibilityRole="header" style={styles.title}>{tr("restore.restoringTitle")}</Text>
                  <Text testID="restore-progress" accessibilityLiveRegion="polite" style={styles.text}>
                    {progress && progress[1] > 0 ? tr("restore.progress", { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] }) : tr("restore.restoring")}
                  </Text>
                  <Text style={styles.text}>{tr("restore.keepOpen")}</Text>
                </>
              )}
              {step === "done" && result && miss && (
                <>
                  <Text accessibilityRole="header" style={styles.title}>{tr("restore.doneTitle")}</Text>
                  <Text style={styles.text}>{tr("restore.entries", { n: result.entries })}</Text>
                  <Text style={styles.text}>{tr("restore.photos", { n: result.photos })}</Text>
                  <Text style={styles.text}>{tr("restore.voice", { n: result.audio })}</Text>
                  {result.missing.length > 0 && (
                    <>
                      <Text style={styles.text}>{tr("restore.missingCount", { n: result.missing.length })}</Text>
                      <Text style={styles.text}>{tr(miss.more ? "restore.missingDaysMore" : "restore.missingDays", { days: miss.days.map(longDate).join(", ") })}</Text>
                    </>
                  )}
                  <Button testID="restore-done" label={tr("restore.done")} accessibilityLabel={tr("restore.done")} onPress={finish} style={styles.cta} />
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  backdrop: { flex: 1, backgroundColor: t.scrim, justifyContent: "center", paddingHorizontal: 20 },
  card: { maxHeight: "90%", backgroundColor: t.surfaceHigh, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border },
  body: { padding: 20, gap: 10 },
  tile: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: t.secondarySoft, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  title: { ...type.title, color: t.text },
  strong: { ...type.bodyMedium, color: t.text, marginTop: 6 },
  text: { ...type.body, color: t.textMuted },
  cta: { marginTop: 12 },
}));
