import { useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView } from "react-native";

import { DateField } from "@/components/DateField";
import { Header } from "@/components/Header";
import { Button, FooterBar, Hint, Input, Label, Row, Switch } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { parseISO } from "@/lib/compose";
import type { Baby } from "@/lib/db";
import { makeStyles } from "@/theme";

export type BabyFields = Pick<Baby, "name" | "birth_date" | "due_date">;

/** The Add baby and Edit baby screen. `onSave` leaves the screen; if it throws, the error shows and Save works again. */
export function BabyForm({ title, ids, initial, disabled, onSave, children }: {
  title: string;
  ids: { back: string; name: string; birth: string; dueToggle: string; due: string; save: string };
  initial?: Baby;
  disabled?: boolean;
  onSave: (fields: BabyFields) => Promise<void>;
  children?: ReactNode;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [touched, setTouched] = useState(!!initial); // a prefilled name can only be empty because it was erased
  const [birth, setBirth] = useState(() => parseISO(initial?.birth_date) ?? new Date());
  const [hasDue, setHasDue] = useState(!!initial?.due_date);
  const [due, setDue] = useState(() => parseISO(initial?.due_date ?? undefined) ?? new Date());
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false); // sync guard against a same-frame double tap
  const [error, setError] = useState(false);
  const styles = useStyles();

  const trimmed = name.trim();
  const valid = !saving && !disabled && trimmed.length > 0 && todayISO(birth) <= todayISO();

  async function save() {
    if (busyRef.current || !valid) return;
    busyRef.current = true;
    setSaving(true);
    setError(false);
    try {
      await onSave({ name: trimmed, birth_date: todayISO(birth), due_date: hasDue ? todayISO(due) : null });
    } catch {
      setError(true);
      busyRef.current = false;
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Header backTestID={ids.back} title={title} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Label>{tr("common.babyName")}</Label>
        <Input
          testID={ids.name}
          accessibilityLabel={tr("common.babyName")}
          value={name}
          onChangeText={setName}
          onBlur={() => setTouched(true)}
          placeholder={tr("common.namePlaceholder")}
          returnKeyType="done"
          error={touched && !trimmed}
        />
        {touched && !trimmed && <Hint>{tr("common.nameRequired")}</Hint>}

        <Label>{tr("common.birthDate")}</Label>
        <DateField label={tr("common.birthDate")} testID={ids.birth} value={birth} maximumDate={new Date()} onChange={setBirth} />

        <Row label={tr("common.addDueDate")}>
          <Switch testID={ids.dueToggle} accessibilityLabel={tr("common.addDueDate")} value={hasDue} onValueChange={setHasDue} />
        </Row>
        {hasDue && <DateField label={tr("common.dueDate")} testID={ids.due} value={due} onChange={setDue} />}
        {children}
      </ScrollView>
      <FooterBar>
        {error && <Hint>{tr("common.saveFailed")}</Hint>}
        <Button
          testID={ids.save}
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
