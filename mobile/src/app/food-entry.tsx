import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { Button, Hint, Input, Label, Row, Switch } from "@/components/ui";
import { fmtDate, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { addFood, deleteFood, getFood, updateFood } from "@/lib/food";
import { makeStyles, radius, type } from "@/theme";

const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export default function FoodEntry() {
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const { baby } = useBaby();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [ready, setReady] = useState(!id);
  const [name, setName] = useState("");
  const [date, setDate] = useState(() => new Date());
  const [reaction, setReaction] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false); // same-frame double tap would insert two rows
  const [error, setError] = useState(false);
  const styles = useStyles();

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getFood(db, id)
      .then((f) => {
        if (cancelled) return;
        if (!f) return router.back();
        setName(f.name);
        setDate(dateOf(f.first_date));
        setReaction(f.reaction);
        setNote(f.note ?? "");
        setReady(true);
      })
      .catch(() => !cancelled && router.back());
    return () => {
      cancelled = true;
    };
  }, [db, id]);

  if (!baby || !ready) return null;

  const iso = todayISO(date);
  const inRange = iso <= todayISO() && iso >= baby.birth_date;
  const valid = !saving && name.trim() !== "" && inRange;

  async function onSave() {
    if (!valid || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(false);
    const item = { id: id ?? Crypto.randomUUID(), baby_id: baby!.id, name: name.trim(), first_date: iso, reaction, note: note.trim() || null };
    try {
      await (id ? updateFood(db, item) : addFood(db, item));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.back();
    } catch {
      setError(true);
      savingRef.current = false;
      setSaving(false);
    }
  }

  function onDelete() {
    Alert.alert(tr("food.deleteTitle"), tr("food.deleteBody"), [
      { text: tr("common.cancel"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: () => deleteFood(db, id!).then(() => router.back(), () => setError(true)),
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 20, paddingBottom: bottom + 20 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={styles.modal}>
        <Text style={styles.eyebrow}>{tr("food.title")}</Text>
        <Text accessibilityRole="header" style={styles.title}>{tr(id ? "food.edit" : "food.add")}</Text>
        <Label>{tr("food.name")}</Label>
        <Input testID="food-name" accessibilityLabel={tr("food.name")} value={name} onChangeText={setName} placeholder={tr("food.namePlaceholder")} />
        <Label>{tr("food.date")}</Label>
        <DateField label={tr("food.date")} testID="food-date" value={date} maximumDate={new Date()} onChange={setDate} />
        {!inRange && <Hint>{tr("common.dateRange", { from: fmtDate(baby.birth_date, { year: "numeric", month: "long", day: "numeric" }) })}</Hint>}
        <Row label={tr("food.reaction")}>
          <Switch testID="food-reaction" accessibilityLabel={tr("food.reaction")} value={reaction} onValueChange={setReaction} />
        </Row>
        <Label>{tr("food.note")}</Label>
        <Input testID="food-note" accessibilityLabel={tr("food.note")} value={note} onChangeText={setNote} placeholder={tr("common.notePlaceholder")} multiline style={styles.note} />
        {error && <Hint>{tr("common.saveFailed")}</Hint>}
        <View style={styles.actions}>
          <Button testID="food-cancel" variant="ghost" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} onPress={() => router.back()} style={styles.flex} />
          <Button testID="food-save" label={tr("common.save")} accessibilityLabel={tr("common.save")} accessibilityState={{ disabled: !valid }} disabled={!valid} onPress={onSave} style={styles.flex} />
        </View>
        {id && <Button testID="food-delete" variant="danger" icon="trash" label={tr("common.delete")} accessibilityLabel={tr("common.delete")} onPress={onDelete} />}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20 },
  modal: { backgroundColor: t.surfaceHigh, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border, padding: 20, gap: 12 },
  eyebrow: { ...type.eyebrow, color: t.textMuted },
  title: { ...type.title, color: t.text },
  note: { minHeight: 88 },
  actions: { flexDirection: "row", gap: 12, marginTop: 8 },
  flex: { flex: 1, paddingHorizontal: 12 },
}));
