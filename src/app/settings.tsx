import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { ensureChannel, syncVaccineReminders } from "@/lib/reminders";
import { scheduleFor } from "@/lib/vaccines";
import { theme } from "@/theme";

const COUNTRIES = ["US", "GB", "VN", "AU", "WHO"]; // WHO is shown as "Other"
const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export default function Settings() {
  const db = useSQLiteContext();
  const { baby, setBaby } = useBaby();
  const { top, bottom } = useSafeAreaInsets();
  const [name, setName] = useState(baby?.name ?? "");
  const [birth, setBirth] = useState(() => toDate(baby?.birth_date ?? todayISO()));
  const [hasDue, setHasDue] = useState(!!baby?.due_date);
  const [due, setDue] = useState(() => toDate(baby?.due_date ?? todayISO()));
  const [country, setCountry] = useState(baby?.country ?? "WHO");
  const [leaps, setLeaps] = useState(baby?.show_leaps ?? true);
  const [saving, setSaving] = useState(false); // also true while the reminders toggle awaits permission
  const busyRef = useRef(false); // sync guard: a same-frame double tap, or Save during the toggle, must not run twice
  const [error, setError] = useState(false);
  const [remind, setRemind] = useState(() => Storage.getItemSync("reminders:enabled") === "1");
  const [denied, setDenied] = useState(false);
  if (!baby) return null;

  const trimmed = name.trim();
  const valid = !saving && trimmed.length > 0 && todayISO(birth) <= todayISO();

  async function save() {
    if (!valid || !baby || busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setError(false);
    const next = {
      name: trimmed,
      birth_date: todayISO(birth),
      due_date: hasDue ? todayISO(due) : null,
      country,
      show_leaps: leaps,
    };
    try {
      await saveBaby(db, next);
      setBaby(next);
      await syncVaccineReminders(db, next); // swallows its own errors
      router.back();
    } catch {
      setError(true);
      busyRef.current = false;
      setSaving(false);
    }
  }

  async function toggleReminders(on: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setDenied(false);
    let enabled = false;
    if (on) {
      try {
        await ensureChannel();
        enabled = (await Notifications.requestPermissionsAsync()).granted;
      } catch {
        enabled = false;
      }
      setDenied(!enabled);
    }
    Storage.setItemSync("reminders:enabled", enabled ? "1" : "0");
    setRemind(enabled);
    syncVaccineReminders(db, baby!); // off: cancels everything scheduled
    busyRef.current = false;
    setSaving(false);
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 40 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable testID="settings-back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Text style={styles.body}>‹ Back</Text>
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>Settings</Text>

      <Text style={styles.label}>Baby&apos;s name</Text>
      <TextInput
        testID="settings-name"
        accessibilityLabel="Baby's name"
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Name"
        placeholderTextColor={theme.muted}
      />
      {!trimmed && <Text style={styles.hint}>Please enter a name</Text>}

      <Text style={styles.label}>Birth date</Text>
      <DateField label="Birth date" testID="settings-birth-date" value={birth} maximumDate={new Date()} onChange={setBirth} />

      <View style={styles.row}>
        <Text style={styles.label}>Add due date</Text>
        <Switch testID="settings-due-toggle" accessibilityLabel="Add due date" value={hasDue} onValueChange={setHasDue} />
      </View>
      {hasDue && <DateField label="Due date" testID="settings-due-date" value={due} onChange={setDue} />}

      <Text style={styles.label}>Country</Text>
      <View style={styles.chips}>
        {COUNTRIES.map((c) => (
          <Pressable
            key={c}
            testID={`settings-country-${c}`}
            accessibilityRole="button"
            accessibilityLabel={`Country ${c === "WHO" ? "Other" : c}`}
            accessibilityState={{ selected: country === c }}
            onPress={() => setCountry(c)}
            style={[styles.chip, country === c && { backgroundColor: theme.primary }]}
          >
            <Text style={styles.body}>{c === "WHO" ? "Other" : c}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.row}>
        <Text style={styles.label}>Show developmental leap windows</Text>
        <Switch testID="settings-leaps" accessibilityLabel="Show developmental leap windows" value={leaps} onValueChange={setLeaps} />
      </View>

      {error && <Text style={styles.hint}>Couldn&apos;t save. Please try again.</Text>}
      <Pressable
        testID="settings-save"
        accessibilityRole="button"
        accessibilityLabel="Save"
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={save}
        style={[styles.button, !valid && { opacity: 0.4 }]}
      >
        <Text style={styles.buttonText}>Save</Text>
      </Pressable>

      {scheduleFor(country) && (
        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.label}>Vaccine reminders</Text>
            <Switch testID="settings-reminders" accessibilityLabel="Vaccine reminders" value={remind} disabled={saving} onValueChange={toggleReminders} />
          </View>
          {denied && <Text style={styles.body}>Notifications are off in your phone&apos;s system settings.</Text>}
        </View>
      )}

      <Text style={styles.muted}>Your diary stays on this phone.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 12 },
  back: { minWidth: 44, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  title: { fontSize: 28, fontWeight: "700", color: theme.text },
  label: { fontSize: 16, color: theme.text, flexShrink: 1 },
  body: { fontSize: 16, color: theme.text },
  muted: { fontSize: 16, color: theme.muted, marginTop: 12 },
  input: { minHeight: 48, fontSize: 16, color: theme.text, backgroundColor: theme.white, borderRadius: 12, paddingHorizontal: 12 },
  hint: { fontSize: 16, color: "#B3483F" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  section: { marginTop: 12, gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, minWidth: 48, paddingHorizontal: 16, justifyContent: "center", alignItems: "center", borderRadius: 24, backgroundColor: theme.white },
  button: { minHeight: 48, marginTop: 12, borderRadius: 24, backgroundColor: theme.primary, justifyContent: "center", alignItems: "center" },
  buttonText: { fontSize: 18, fontWeight: "600", color: theme.text },
});
