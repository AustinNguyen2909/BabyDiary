import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { Button, Hint, Input, Label } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { logVaccinesDone } from "@/lib/db";
import { track } from "@/lib/monitoring";
import { syncVaccineReminders } from "@/lib/reminders";
import { scheduleFor } from "@/lib/vaccines";
import { makeStyles, radius, type } from "@/theme";

export default function LogVaccine() {
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const { baby } = useBaby();
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const [date, setDate] = useState(() => new Date());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const styles = useStyles();
  if (!baby) return null;

  const wanted = (ids ?? "").split(",");
  const items = (scheduleFor(baby.country, lang)?.items ?? []).filter((i) => wanted.includes(i.id));
  const iso = todayISO(date);
  const inRange = iso <= todayISO() && iso >= baby.birth_date;
  const valid = !saving && items.length > 0 && inRange;

  async function onSave() {
    if (!valid) return;
    setSaving(true);
    setError(false);
    try {
      await logVaccinesDone(db, baby!.id, items, iso, note.trim() || null, Crypto.randomUUID());
      track("entry_saved", { type: "vaccine", has_photo: false, has_voice: false });
      await syncVaccineReminders(db); // swallows its own errors
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.back();
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 20, paddingBottom: bottom + 20 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={styles.modal}>
        <Text style={styles.eyebrow}>{tr("vaccine.eyebrow")}</Text>
        <Text style={styles.title}>{tr("vaccine.title")}</Text>
        {items.map((i) => (
          <Text key={i.id} style={styles.body}>{i.name}</Text>
        ))}
        <Label>{tr("vaccine.dateGiven")}</Label>
        <DateField label={tr("vaccine.dateGiven")} testID="log-vaccine-date" value={date} maximumDate={new Date()} onChange={setDate} />
        {!inRange && <Hint>{tr("common.dateRange", { from: fmtDate(baby.birth_date, { year: "numeric", month: "long", day: "numeric" }) })}</Hint>}
        <Label>{tr("vaccine.note")}</Label>
        <Input testID="log-vaccine-note" accessibilityLabel={tr("vaccine.note")} value={note} onChangeText={setNote} placeholder={tr("common.notePlaceholder")} multiline style={styles.note} />
        {error && <Hint>{tr("common.saveFailed")}</Hint>}
        <View style={styles.actions}>
          <Button testID="log-vaccine-cancel" variant="ghost" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} onPress={() => router.back()} style={styles.flex} />
          <Button
            testID="log-vaccine-save"
            loading={saving}
            label={tr("vaccine.save")}
            accessibilityLabel={tr("common.save")}
            accessibilityState={{ disabled: !valid }}
            disabled={!valid}
            onPress={onSave}
            style={styles.flex}
          />
        </View>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20 },
  modal: { backgroundColor: t.surfaceHigh, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border, padding: 20, gap: 12 },
  eyebrow: { ...type.eyebrow, color: t.alert },
  title: { ...type.title, color: t.text },
  body: { ...type.body, color: t.text },
  note: { minHeight: 88 },
  actions: { flexDirection: "row", gap: 12, marginTop: 8 },
  flex: { flex: 1, paddingHorizontal: 12 },
}));
