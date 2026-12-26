import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView } from "react-native";

import { DateField } from "@/components/DateField";
import { Header } from "@/components/Header";
import { Button, FooterBar, Hint, Input, Label, Row, Switch } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { track } from "@/lib/monitoring";
import { syncVaccineReminders } from "@/lib/reminders";
import { makeStyles } from "@/theme";

export default function AddBaby() {
  const db = useSQLiteContext();
  const { baby: active, babies, setBaby } = useBaby();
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
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Header backTestID="add-baby-back" title={tr("addBaby.title")} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
      </ScrollView>
      <FooterBar>
        {error && <Hint>{tr("common.saveFailed")}</Hint>}
        <Button
          testID="add-baby-save"
          label={tr("common.save")}
          accessibilityLabel={tr("common.save")}
          accessibilityState={{ disabled: !valid }}
          disabled={!valid}
          onPress={save}
        />
      </FooterBar>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 12, paddingTop: 8, paddingBottom: 16 },
}));
