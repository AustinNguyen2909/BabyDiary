import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import kv from "expo-sqlite/kv-store";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from "react-native";

import { Button, Hint, Icon, Input, Label } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { useBaby } from "@/lib/baby-context";
import { countEntries } from "@/lib/db";
import { removeBaby } from "@/lib/delete-baby";
import { nameMatches } from "@/lib/delete-baby-name";
import { dropFiles } from "@/lib/drop-files";
import { exportAndShare } from "@/lib/export";
import { syncVaccineReminders } from "@/lib/reminders";
import { makeStyles, radius, type, useTheme } from "@/theme";

/** Settings section: button, confirmation modal and the delete itself. Rendered only when there is more than one baby. */
export function DeleteBaby({ disabled, onBusyChange }: { disabled?: boolean; onBusyChange?: (busy: boolean) => void }) {
  const db = useSQLiteContext();
  const { baby, babies, setBabies } = useBaby();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const mounted = useRef(true);
  const act = useRef(false); // sync guard: delete or export is running
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<[number, number] | null>(null);
  const [exportError, setExportError] = useState<"" | "error" | "noSpace">("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => { onBusyChange?.(open); }, [open, onBusyChange]);

  if (!baby || babies.length < 2) return null;
  const busy = deleting || exporting;

  async function show() {
    if (act.current || disabled || !baby) return;
    setTyped("");
    setFailed(false);
    setExportError("");
    const n = await countEntries(db, baby.id).catch(() => null);
    if (n === null || !mounted.current) return; // never ask for a delete with a wrong count
    setCount(n);
    setOpen(true);
  }

  function cancel() {
    if (!act.current) setOpen(false);
  }

  async function exportFirst() {
    if (act.current || !baby) return;
    act.current = true;
    setExporting(true);
    setExportError("");
    setExportProgress(null);
    try {
      const r = await exportAndShare(db, baby.id, (done, total) => setExportProgress([done, total]));
      if (r !== "ok") setExportError(r === "noSpace" ? "noSpace" : "error");
    } catch {
      setExportError("error");
    } finally {
      act.current = false;
      setExporting(false);
    }
  }

  async function confirm() {
    if (act.current || !baby || !nameMatches(typed, baby.name)) return;
    act.current = true;
    setDeleting(true);
    setFailed(false);
    const remaining = babies.filter((b) => b.id !== baby.id);
    try {
      await removeBaby(db, baby, babies, { kv, drop: (f) => dropFiles(db, f) });
    } catch {
      act.current = false;
      if (mounted.current) {
        setDeleting(false);
        setFailed(true);
      }
      return;
    }
    act.current = false;
    setBabies(remaining); // even when the screen is gone: the app must not keep the deleted baby
    syncVaccineReminders(db, remaining[0]); // not awaited; cancels everything first, so the deleted baby's reminders go
    if (!mounted.current) return;
    setDeleting(false);
    setOpen(false);
    router.dismissTo("/"); // the Settings form still holds the deleted baby; saving it would re-create it
  }

  const exportLabel = !exporting
    ? tr("restore.exportFirst")
    : exportProgress
      ? tr("settings.exportProgress", { n: Math.min(exportProgress[0] + 1, exportProgress[1]), total: exportProgress[1] })
      : tr("settings.exportBusy");
  const label = tr("settings.deleteBaby", { name: baby.name });
  const matches = nameMatches(typed, baby.name);

  return (
    <>
      <Button testID="settings-delete-baby" variant="danger" label={label} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={!!disabled} onPress={show} />
      <Modal transparent animationType="fade" visible={open} onRequestClose={cancel}>
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.backdrop}>
            <View style={styles.card}>
              <ScrollView contentContainerStyle={styles.body} bounces={false} keyboardShouldPersistTaps="handled">
                <View style={styles.tile}><Icon name="alertCircle" size={22} color={t.onSecondarySoft} /></View>
                <Text accessibilityRole="header" style={styles.title}>{tr("deleteBaby.title", { name: baby.name })}</Text>
                <Text style={styles.text}>{tr("deleteBaby.body", { count })}</Text>
                {!!exportError && <Hint>{tr(exportError === "noSpace" ? "settings.exportNoSpace" : "settings.exportError")}</Hint>}
                {count > 0 && (
                  <Button testID="delete-baby-export-first" variant="soft" label={exportLabel} accessibilityLabel={exportLabel} accessibilityState={{ disabled: busy, busy: exporting }} disabled={busy} onPress={exportFirst} />
                )}
                <Label>{tr("deleteBaby.typeLabel", { name: baby.name })}</Label>
                <Input testID="delete-baby-name" accessibilityLabel={tr("deleteBaby.typeLabel", { name: baby.name })} value={typed} onChangeText={setTyped} autoCorrect={false} editable={!busy} />
                {failed && <Hint testID="delete-baby-error">{tr("deleteBaby.error")}</Hint>}
                <Button testID="delete-baby-confirm" variant="danger" label={tr("common.delete")} accessibilityLabel={tr("common.delete")} accessibilityState={{ disabled: !matches || busy, busy: deleting }} disabled={!matches || busy} onPress={confirm} />
                <Button testID="delete-baby-cancel" variant="quiet" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} accessibilityState={{ disabled: busy }} disabled={busy} onPress={cancel} />
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: t.scrim, justifyContent: "center", paddingHorizontal: 20 },
  card: { maxHeight: "90%", backgroundColor: t.surfaceHigh, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border },
  body: { padding: 20, gap: 10 },
  tile: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: t.secondarySoft, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  title: { ...type.title, color: t.text },
  text: { ...type.body, color: t.textMuted },
}));
