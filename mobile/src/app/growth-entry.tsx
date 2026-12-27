import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Fragment, useEffect, useRef, useState } from "react";
import { Alert, Text, View, type TextInputInstance } from "react-native";

import { DateField } from "@/components/DateField";
import { PopupCard } from "@/components/PopupCard";
import { Button, DECIMAL_KEYBOARD, Hint, Input, Label } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { addGrowth, deleteGrowth, fromMetric, getGrowth, likelyTypo, MEASURES, metricOf, unitKey, updateGrowth, valueOf, type Growth, type Measure } from "@/lib/growth";
import { getUnits } from "@/lib/growth-units";
import { track } from "@/lib/monitoring";
import { makeStyles, type } from "@/theme";

const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
type Texts = Record<Measure, string>;
const EXAMPLES: Record<ReturnType<typeof unitKey>, number> = { kg: 6.2, lb: 13.5, cm: 62, in: 24.5 };
const HEAD_EXAMPLES = { cm: 41, in: 16 };
const EMPTY: Texts = { weight: "", length: "", head: "" };

export default function GrowthEntry() {
  const db = useSQLiteContext();
  const { baby } = useBaby();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const units = getUnits();
  const [ready, setReady] = useState(!id);
  const [date, setDate] = useState(() => new Date());
  const [texts, setTexts] = useState<Texts>(EMPTY);
  const original = useRef<Growth | null>(null);
  const initial = useRef<Texts>(EMPTY); // an untouched field keeps its exact stored value, not a rounded round trip
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false); // same-frame double tap would insert two rows
  const [error, setError] = useState(false);
  const inputs = useRef<(TextInputInstance | null)[]>([]); // the measures in order, then the note
  const styles = useStyles();

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getGrowth(db, id)
      .then((g) => {
        if (cancelled) return;
        if (!g) return router.back();
        original.current = g;
        const tx = Object.fromEntries(MEASURES.map((m) => [m, valueOf(g, m) === null ? "" : String(fromMetric(m, units, valueOf(g, m)!))])) as Texts;
        initial.current = tx;
        setTexts(tx);
        setDate(dateOf(g.date));
        setNote(g.note ?? "");
        setReady(true);
      })
      .catch(() => !cancelled && router.back());
    return () => {
      cancelled = true;
    };
  }, [db, id, units]);

  if (!baby || !ready) return null;

  const iso = todayISO(date);
  const inRange = iso <= todayISO() && iso >= baby.birth_date;
  const parsed = MEASURES.map((m) => (texts[m].trim() === "" ? null : metricOf(m, units, texts[m]))); // whole g / mm, never 0
  const badField = MEASURES.some((m, i) => texts[m].trim() !== "" && parsed[i] === null);
  const any = parsed.some((v) => v !== null);
  const valid = !saving && inRange && any && !badField;

  const metric = (m: Measure, i: number): number | null => {
    if (parsed[i] === null) return null;
    const o = original.current && valueOf(original.current, m);
    return o && texts[m] === initial.current[m] ? o : parsed[i];
  };

  async function save(item: Growth) {
    savingRef.current = true;
    setSaving(true);
    setError(false);
    try {
      await (id ? updateGrowth(db, item) : addGrowth(db, item));
      if (!id) track("growth_saved");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.back();
    } catch {
      setError(true);
      savingRef.current = false;
      setSaving(false);
    }
  }

  function onSave() {
    if (!valid || savingRef.current) return;
    const [weight_g, length_mm, head_mm] = MEASURES.map(metric);
    const item: Growth = { id: id ?? Crypto.randomUUID(), baby_id: baby!.id, date: iso, weight_g, length_mm, head_mm, note: note.trim() || null };
    const num = new Intl.NumberFormat(lang);
    const odd = MEASURES.flatMap((m) => {
      const v = valueOf(item, m);
      return v !== null && likelyTypo(m, v) ? [`${num.format(fromMetric(m, units, v))} ${tr(`growth.unit.${unitKey(m, units)}`)}`] : [];
    });
    if (!odd.length) return void save(item);
    savingRef.current = true; // one alert at a time
    Alert.alert(tr("growth.typoTitle"), tr("growth.typoBody", { value: odd.join(", ") }), [
      { text: tr("growth.change"), style: "cancel", onPress: () => void (savingRef.current = false) },
      { text: tr("growth.keep"), onPress: () => void save(item) },
    ], { onDismiss: () => void (savingRef.current = false) });
  }

  function onDelete() {
    Alert.alert(tr("growth.deleteTitle"), tr("growth.deleteBody"), [
      { text: tr("common.cancel"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: () => {
          setSaving(true); // the card must not close while deleting
          deleteGrowth(db, id!).then(() => router.back(), () => {
            setSaving(false);
            setError(true);
          });
        },
      },
    ]);
  }

  return (
    <PopupCard canClose={!saving}>
      <Text style={styles.eyebrow}>{tr("growth.title")}</Text>
      <Text accessibilityRole="header" style={styles.title}>{tr(id ? "growth.edit" : "growth.add")}</Text>
      <Label>{tr("growth.date")}</Label>
      <DateField label={tr("growth.date")} testID="growth-date" value={date} maximumDate={new Date()} onChange={setDate} />
      {!inRange && <Hint>{tr("common.dateRange", { from: fmtDate(baby.birth_date, { year: "numeric", month: "long", day: "numeric" }) })}</Hint>}
      {MEASURES.map((m, i) => {
        const name = `${tr(`growth.${m}`)} (${tr(`growth.unit.${unitKey(m, units)}`)})`;
        const unit = unitKey(m, units);
        const example = m === "head" ? HEAD_EXAMPLES[unit as "cm" | "in"] : EXAMPLES[unit];
        return (
          <Fragment key={m}>
            <Label>{name}</Label>
            <Input
              testID={`growth-${m}`}
              accessibilityLabel={name}
              value={texts[m]}
              onChangeText={(v) => setTexts((s) => ({ ...s, [m]: v }))}
              placeholder={tr("common.example", { value: new Intl.NumberFormat(lang).format(example) })}
              keyboardType={DECIMAL_KEYBOARD}
              ref={(r) => { inputs.current[i] = r; }}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => inputs.current[i + 1]?.focus()}
              error={texts[m].trim() !== "" && parsed[i] === null}
            />
          </Fragment>
        );
      })}
      <Label>{tr("growth.note")}</Label>
      <Input ref={(r) => { inputs.current[MEASURES.length] = r; }} returnKeyType="done" submitBehavior="blurAndSubmit" testID="growth-note" accessibilityLabel={tr("growth.note")} value={note} onChangeText={setNote} placeholder={tr("common.notePlaceholder")} multiline style={styles.note} />
      {error && <Hint>{tr("common.saveFailed")}</Hint>}
      <View style={styles.actions}>
        <Button testID="growth-cancel" variant="ghost" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} accessibilityState={{ disabled: saving }} disabled={saving} onPress={() => router.back()} style={styles.flex} />
        <Button testID="growth-save" label={tr("common.save")} accessibilityLabel={tr("common.save")} accessibilityState={{ disabled: !valid }} disabled={!valid} onPress={onSave} style={styles.flex} />
      </View>
      {id && <Button testID="growth-delete" variant="danger" icon="trash" label={tr("common.delete")} accessibilityLabel={tr("common.delete")} accessibilityState={{ disabled: saving }} disabled={saving} onPress={onDelete} />}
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
