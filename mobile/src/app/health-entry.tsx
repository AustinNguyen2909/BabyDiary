import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import { Alert, Text, View, type TextInputInstance } from "react-native";

import { DateField } from "@/components/DateField";
import { PopupCard } from "@/components/PopupCard";
import { Button, DECIMAL_KEYBOARD, Hint, Input, Label } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { useBaby } from "@/lib/baby-context";
import { addHealth, atOf, dateOfAt, deleteHealth, getHealth, HEALTH_KINDS, parseTemp, plausibleTemp, updateHealth, type HealthKind } from "@/lib/health";
import { track } from "@/lib/monitoring";
import { makeStyles, type } from "@/theme";

export default function HealthEntry() {
  const db = useSQLiteContext();
  const { baby } = useBaby();
  const { kind: kindParam, id } = useLocalSearchParams<{ kind?: string; id?: string }>();
  const [kind, setKind] = useState<HealthKind | null>(HEALTH_KINDS.find((k) => k === kindParam) ?? null);
  const [when, setWhen] = useState(() => new Date());
  const [temp, setTemp] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false); // same-frame double tap would insert two rows
  const [error, setError] = useState(false);
  const noteInput = useRef<TextInputInstance>(null);
  const styles = useStyles();

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getHealth(db, id)
      .then((h) => {
        if (cancelled) return;
        if (!h) return router.back();
        setKind(h.kind);
        setWhen(dateOfAt(h.at));
        setTemp(h.temp_c === null ? "" : String(h.temp_c));
        setText(h.text ?? "");
        setNote(h.note ?? "");
      })
      .catch(() => !cancelled && router.back());
    return () => {
      cancelled = true;
    };
  }, [db, id]);

  if (!baby || !kind) return null;

  const t = parseTemp(temp);
  const tempBad = kind === "temperature" && temp.trim() !== "" && (t === null || !plausibleTemp(t));
  const filled = kind === "temperature" ? t !== null && !tempBad : kind === "visit" ? true : text.trim() !== "";
  const valid = !saving && filled;
  const setDay = (d: Date) => setWhen((w) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), w.getHours(), w.getMinutes()));
  const setTime = (d: Date) => setWhen((w) => new Date(w.getFullYear(), w.getMonth(), w.getDate(), d.getHours(), d.getMinutes()));

  async function onSave() {
    if (!valid || !kind || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(false);
    const item = {
      id: id ?? Crypto.randomUUID(),
      baby_id: baby!.id,
      at: atOf(when),
      kind,
      temp_c: kind === "temperature" ? t : null,
      text: kind === "symptom" || kind === "medicine" ? text.trim() : null,
      note: kind === "temperature" || kind === "visit" ? note.trim() || null : null,
    };
    try {
      await (id ? updateHealth(db, item) : addHealth(db, item));
      if (!id) track("health_log_saved");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.back();
    } catch {
      setError(true);
      savingRef.current = false;
      setSaving(false);
    }
  }

  function onDelete() {
    Alert.alert(tr("health.deleteTitle"), tr("health.deleteBody"), [
      { text: tr("common.cancel"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: () => {
          setSaving(true); // the card must not close while deleting
          deleteHealth(db, id!).then(() => router.back(), () => {
            setSaving(false);
            setError(true);
          });
        },
      },
    ]);
  }

  return (
    <PopupCard canClose={!saving}>
      <Text style={styles.eyebrow}>{tr("health.eyebrow")}</Text>
      <Text accessibilityRole="header" style={styles.title}>{tr(`health.${kind}`)}</Text>
      <Label>{tr("health.date")}</Label>
      <DateField label={tr("health.date")} testID="health-date" value={when} maximumDate={new Date()} onChange={setDay} />
      <Label>{tr("health.time")}</Label>
      <DateField label={tr("health.time")} testID="health-time" mode="time" value={when} onChange={setTime} />
      {kind === "temperature" && (
        <>
          <Label>{tr("health.tempLabel")}</Label>
          <Input testID="health-temp" accessibilityLabel={tr("health.tempLabel")} value={temp} onChangeText={setTemp} placeholder={tr("health.tempPlaceholder")} keyboardType={DECIMAL_KEYBOARD} error={tempBad} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => noteInput.current?.focus()} />
          {tempBad && <Hint testID="health-check-number">{tr("health.checkNumber")}</Hint>}
        </>
      )}
      {(kind === "symptom" || kind === "medicine") && (
        <Input returnKeyType="done" submitBehavior="blurAndSubmit" testID="health-text" accessibilityLabel={tr(`health.${kind}`)} value={text} onChangeText={setText} placeholder={tr(kind === "symptom" ? "health.symptomPlaceholder" : "health.medicinePlaceholder")} multiline style={styles.note} />
      )}
      {(kind === "temperature" || kind === "visit") && (
        <>
          {kind === "temperature" && <Label>{tr("health.note")}</Label>}
          <Input
            ref={noteInput}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            testID="health-note"
            accessibilityLabel={tr(kind === "visit" ? "health.visitPlaceholder" : "health.note")}
            value={note}
            onChangeText={setNote}
            placeholder={tr(kind === "visit" ? "health.visitPlaceholder" : "common.notePlaceholder")}
            multiline
            style={styles.note}
          />
        </>
      )}
      {error && <Hint>{tr("common.saveFailed")}</Hint>}
      <View style={styles.actions}>
        <Button testID="health-cancel" variant="ghost" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} accessibilityState={{ disabled: saving }} disabled={saving} onPress={() => router.back()} style={styles.flex} />
        <Button testID="health-save" label={tr("common.save")} accessibilityLabel={tr("common.save")} accessibilityState={{ disabled: !valid }} disabled={!valid} onPress={onSave} style={styles.flex} />
      </View>
      {id && <Button testID="health-delete" variant="danger" icon="trash" label={tr("common.delete")} accessibilityLabel={tr("common.delete")} accessibilityState={{ disabled: saving }} disabled={saving} onPress={onDelete} />}
    </PopupCard>
  );
}

const useStyles = makeStyles((t) => ({
  eyebrow: { ...type.eyebrow, color: t.textMuted },
  title: { ...type.title, color: t.text },
  note: { minHeight: 88 },
  actions: { flexDirection: "row", gap: 12, marginTop: 8 },
  flex: { flex: 1, paddingHorizontal: 12 },
}));
