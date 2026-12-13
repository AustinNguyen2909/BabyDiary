import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { logVaccinesDone } from "@/lib/db";
import { syncVaccineReminders } from "@/lib/reminders";
import { scheduleFor } from "@/lib/vaccines";
import { theme } from "@/theme";

export default function LogVaccine() {
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const { baby } = useBaby();
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const [date, setDate] = useState(() => new Date());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  if (!baby) return null;

  const wanted = (ids ?? "").split(",");
  const items = (scheduleFor(baby.country)?.items ?? []).filter((i) => wanted.includes(i.id));
  const iso = todayISO(date);
  const inRange = iso <= todayISO() && iso >= baby.birth_date;
  const valid = !saving && items.length > 0 && inRange;

  async function onSave() {
    if (!valid) return;
    setSaving(true);
    setError(false);
    try {
      await logVaccinesDone(db, items, iso, note.trim() || null, Crypto.randomUUID());
      await syncVaccineReminders(db, baby!); // swallows its own errors
      router.back();
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.content, { paddingTop: top + 20, paddingBottom: bottom + 20 }]} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Log vaccines done</Text>
      {items.map((i) => (
        <Text key={i.id} style={styles.body}>{i.name}</Text>
      ))}
      <Text style={styles.body}>Date given</Text>
      <DateField
        label="Date given"
        testID="log-vaccine-date"
        value={date}
        maximumDate={new Date()}
        onChange={setDate}
      />
      {!inRange && <Text style={styles.hint}>Choose a date between {baby.birth_date} and today.</Text>}
      <TextInput
        testID="log-vaccine-note"
        accessibilityLabel="Note (optional)"
        style={styles.input}
        value={note}
        onChangeText={setNote}
        placeholder="Note (optional)"
        placeholderTextColor={theme.muted}
        multiline
      />
      {error && <Text style={styles.hint}>Couldn&apos;t save. Please try again.</Text>}
      <Pressable
        testID="log-vaccine-save"
        accessibilityRole="button"
        accessibilityLabel="Save"
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={onSave}
        style={[styles.button, !valid && { opacity: 0.4 }]}
      >
        <Text style={styles.buttonText}>Save</Text>
      </Pressable>
      <Pressable
        testID="log-vaccine-cancel"
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        onPress={() => router.back()}
        style={styles.cancel}
      >
        <Text style={styles.body}>Cancel</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: "700", color: theme.text },
  body: { fontSize: 16, color: theme.text },
  input: {
    minHeight: 48,
    fontSize: 16,
    color: theme.text,
    backgroundColor: theme.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  hint: { fontSize: 16, color: "#B3483F" },
  button: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  cancel: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  buttonText: { fontSize: 18, fontWeight: "600", color: theme.text },
});
