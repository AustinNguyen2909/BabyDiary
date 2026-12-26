import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { Button, Hint, Icon, Input, Label, Row, Switch } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { track } from "@/lib/monitoring";
import { syncVaccineReminders } from "@/lib/reminders";
import { makeStyles, radius, type, useTheme } from "@/theme";

export default function AddBaby() {
  const db = useSQLiteContext();
  const { baby: active, babies, setBaby } = useBaby();
  const { top, bottom } = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [birth, setBirth] = useState(() => new Date());
  const [hasDue, setHasDue] = useState(false);
  const [due, setDue] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false); // sync guard against a same-frame double tap
  const [error, setError] = useState(false);
  const [id] = useState(() => Crypto.randomUUID()); // stable across double taps and retries
  const styles = useStyles();
  const { tokens: t } = useTheme();

  const trimmed = name.trim();
  const valid = !saving && trimmed.length > 0 && todayISO(birth) <= todayISO();

  async function save() {
    if (busyRef.current || !valid) return;
    busyRef.current = true;
    setSaving(true);
    setError(false);
    const next = {
      id,
      name: trimmed,
      birth_date: todayISO(birth),
      due_date: hasDue ? todayISO(due) : null,
      country: active?.country ?? "WHO", // changeable in Settings later
      show_leaps: active?.show_leaps ?? true,
    };
    try {
      await saveBaby(db, next);
      setBaby(next);
      track("baby_added", { count: babies.length + 1 });
      syncVaccineReminders(db); // not awaited; swallows its own errors
      router.dismissTo("/"); // Settings underneath still holds the old baby's form: saving it would overwrite the wrong baby
    } catch {
      setError(true);
      busyRef.current = false;
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 40 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Pressable testID="add-baby-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Icon name="chevronLeft" size={20} color={t.text} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>{tr("addBaby.title")}</Text>

      <Label>{tr("common.babyName")}</Label>
      <Input
        testID="add-baby-name"
        accessibilityLabel={tr("common.babyName")}
        value={name}
        onChangeText={setName}
        onBlur={() => setTouched(true)}
        placeholder={tr("common.namePlaceholder")}
        error={touched && !trimmed}
      />
      {touched && !trimmed && <Hint>{tr("common.nameRequired")}</Hint>}

      <Label>{tr("common.birthDate")}</Label>
      <DateField label={tr("common.birthDate")} testID="add-baby-birth" value={birth} maximumDate={new Date()} onChange={setBirth} />

      <Row label={tr("common.addDueDate")}>
        <Switch testID="add-baby-due-toggle" accessibilityLabel={tr("common.addDueDate")} value={hasDue} onValueChange={setHasDue} />
      </Row>
      {hasDue && <DateField label={tr("common.dueDate")} testID="add-baby-due" value={due} onChange={setDue} />}

      {error && <Hint>{tr("common.saveFailed")}</Hint>}
      <Button
        testID="add-baby-save"
        label={tr("common.save")}
        accessibilityLabel={tr("common.save")}
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={save}
        style={styles.cta}
      />
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 12 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  title: { ...type.display, color: t.text, marginBottom: 8 },
  cta: { marginTop: 12 },
}));
