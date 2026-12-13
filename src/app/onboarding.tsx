import { getLocales } from "expo-localization";
import * as Notifications from "expo-notifications";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { ensureChannel, syncVaccineReminders } from "@/lib/reminders";
import { scheduleFor } from "@/lib/vaccines";
import { theme } from "@/theme";

const COUNTRIES = ["US", "GB", "VN", "AU", "Other"];

export default function Onboarding() {
  const db = useSQLiteContext();
  const { setBaby } = useBaby();
  const { top } = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [birth, setBirth] = useState(() => new Date());
  const [hasDue, setHasDue] = useState(false);
  const [due, setDue] = useState(() => new Date());
  const [country, setCountry] = useState(() => {
    const region = getLocales()[0]?.regionCode ?? "";
    return COUNTRIES.includes(region) ? region : "Other";
  });
  const [leaps, setLeaps] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [step, setStep] = useState(1);

  const trimmed = name.trim();
  const valid = !saving && trimmed.length > 0 && todayISO(birth) <= todayISO();

  const baby = {
    name: trimmed,
    birth_date: todayISO(birth),
    due_date: hasDue ? todayISO(due) : null,
    country: country === "Other" ? "WHO" : country,
    show_leaps: leaps,
  };

  async function save(remind: boolean) {
    if (saving) return; // double tap before the disabled state renders
    setSaving(true);
    setError(false);
    try {
      let enabled = false;
      if (remind) {
        try {
          await ensureChannel(); // Android 13 shows the prompt only after a channel exists
          enabled = (await Notifications.requestPermissionsAsync()).granted;
        } catch {
          enabled = false;
        }
      }
      Storage.setItemSync("reminders:enabled", enabled ? "1" : "0");
      await saveBaby(db, baby);
      setBaby(baby); // flips the Stack.Protected guard to the tabs
      syncVaccineReminders(db, baby); // not awaited: never blocks or throws
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  function onContinue() {
    if (!valid) return;
    setError(false);
    if (scheduleFor(baby.country)) setStep(2);
    else save(false);
  }

  if (step === 2)
    return (
      <View style={[styles.content, { flex: 1, backgroundColor: theme.bg, paddingTop: top + 24 }]}>
        <Text style={styles.title}>Remind me before vaccines?</Text>
        <Text style={styles.body}>We&apos;ll send a gentle note a week before and the day before. Everything stays on this phone.</Text>
        {error && <Text style={styles.hint}>Couldn&apos;t save. Please try again.</Text>}
        <Pressable
          testID="reminders-yes"
          accessibilityRole="button"
          accessibilityLabel="Yes, remind me"
          disabled={saving}
          onPress={() => save(true)}
          style={[styles.button, saving && { opacity: 0.4 }]}
        >
          <Text style={styles.buttonText}>Yes, remind me</Text>
        </Pressable>
        <Pressable
          testID="reminders-skip"
          accessibilityRole="button"
          accessibilityLabel="Not now"
          disabled={saving}
          onPress={() => save(false)}
          style={[styles.skip, saving && { opacity: 0.4 }]}
        >
          <Text style={styles.body}>Not now</Text>
        </Pressable>
      </View>
    );

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={[styles.content, { paddingTop: top + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Welcome</Text>

      <Text style={styles.label}>Baby&apos;s name</Text>
      <TextInput
        testID="name-input"
        accessibilityLabel="Baby's name"
        style={styles.input}
        value={name}
        onChangeText={setName}
        onBlur={() => setTouched(true)}
        placeholder="Name"
        placeholderTextColor={theme.muted}
      />
      {touched && !trimmed && <Text style={styles.hint}>Please enter a name</Text>}

      <Text style={styles.label}>Birth date</Text>
      <DateField
        label="Birth date"
        testID="birth-date-button"
        value={birth}
        maximumDate={new Date()}
        onChange={setBirth}
      />

      <View style={styles.row}>
        <Text style={styles.label}>Add due date</Text>
        <Switch accessibilityLabel="Add due date" value={hasDue} onValueChange={setHasDue} />
      </View>
      {hasDue && (
        <DateField label="Due date" testID="due-date-button" value={due} onChange={setDue} />
      )}

      <Text style={styles.label}>Country</Text>
      <View style={styles.chips}>
        {COUNTRIES.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="button"
            accessibilityLabel={`Country ${c}`}
            accessibilityState={{ selected: country === c }}
            onPress={() => setCountry(c)}
            style={[styles.chip, country === c && { backgroundColor: theme.primary }]}
          >
            <Text style={styles.body}>{c}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.row}>
        <Text style={styles.label}>Show developmental leap windows</Text>
        <Switch accessibilityLabel="Show developmental leap windows" value={leaps} onValueChange={setLeaps} />
      </View>

      {error && <Text style={styles.hint}>Couldn&apos;t save. Please try again.</Text>}
      <Pressable
        testID="continue-button"
        accessibilityRole="button"
        accessibilityLabel="Continue"
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={onContinue}
        style={[styles.button, !valid && { opacity: 0.4 }]}
      >
        <Text style={styles.buttonText}>Continue</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  title: { fontSize: 28, fontWeight: "700", color: theme.text },
  label: { fontSize: 16, color: theme.text, flexShrink: 1 },
  body: { fontSize: 16, color: theme.text },
  input: {
    minHeight: 48,
    fontSize: 16,
    color: theme.text,
    backgroundColor: theme.white,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  hint: { fontSize: 16, color: "#B3483F" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 24,
    backgroundColor: theme.white,
  },
  button: {
    minHeight: 48,
    marginTop: 12,
    borderRadius: 24,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  skip: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  buttonText: { fontSize: 18, fontWeight: "600", color: theme.text },
});
