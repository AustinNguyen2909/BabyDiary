import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { currentWeek, daysBetween, formatAge, pillAge, todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { getDoneVaccineIds, latestEntry, type Entry } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { bannerGroup, scheduleFor } from "@/lib/vaccines";
import { weekContent, type FocusCard } from "@/lib/weeks";
import { theme } from "@/theme";

const KEY = "agePill:adjusted";

export default function Home() {
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const { top } = useSafeAreaInsets();
  const [doneIds, setDoneIds] = useState<Set<string> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [showAdjusted, setShowAdjusted] = useState(() => Storage.getItemSync(KEY) === "1");
  const [recent, setRecent] = useState<Entry | null>(null);
  const focused = useIsFocused();
  // Runs on mount too: after onboarding's guard flip the tabs never get a focus event, so useFocusEffect alone misses the first load.
  useEffect(() => {
    let cancelled = false;
    getDoneVaccineIds(db)
      .then((ids) => !cancelled && setDoneIds(ids))
      .catch(() => {}); // no banner if the read fails: better than showing logged doses
    latestEntry(db)
      .then((e) => !cancelled && setRecent(e))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [db, focused]);
  if (!baby) return null;
  const today = todayISO();
  const { age, adjusted, eligible } = pillAge(baby.birth_date, baby.due_date, showAdjusted, today);
  const text = (adjusted ? "Adjusted: " : "") + formatAge(age);
  const toggle = () => {
    Storage.setItemSync(KEY, showAdjusted ? "0" : "1");
    setShowAdjusted(!showAdjusted);
  };
  const week = currentWeek(adjusted ? baby.due_date! : baby.birth_date, today);
  const content = weekContent(week);
  const key = (c: FocusCard) => `dismissed:${week}:${c.id}`;
  const cards = content?.focusCards.filter((c) => !dismissed.includes(key(c)) && Storage.getItemSync(key(c)) !== "1") ?? [];
  const dismiss = (c: FocusCard) => {
    Storage.setItemSync(key(c), "1");
    setDismissed((d) => [...d, key(c)]); // state, not just kv-store, so React Compiler sees the change
    setOpen(null);
  };
  const schedule = scheduleFor(baby.country);
  const vaccine = schedule && doneIds && bannerGroup(baby.birth_date, schedule.items, doneIds, today);
  const days = vaccine ? daysBetween(today, vaccine.dueDate) : 0;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: top + 16, paddingBottom: 32, paddingHorizontal: 20 }}>
      <View style={styles.header} testID="home-header">
        <Text style={styles.name}>{baby.name}</Text>
        {eligible ? (
          <Pressable
            style={styles.pill}
            testID="age-pill"
            hitSlop={8}
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={text}
            accessibilityHint={`Double tap to show ${adjusted ? "chronological" : "adjusted"} age`}
          >
            <Text style={styles.pillText}>{text}</Text>
          </Pressable>
        ) : (
          <View style={styles.pill} testID="age-pill">
            <Text style={styles.pillText}>{text}</Text>
          </View>
        )}
        <Pressable
          testID="open-settings"
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={8}
          onPress={() => router.push("/settings")}
          style={styles.settings}
        >
          <Text style={styles.name}>⚙︎</Text>
        </Pressable>
      </View>
      {vaccine && (
        <View style={styles.card} testID="vaccine-banner">
          <Text style={styles.cardTitle}>{vaccine.overdue ? "Vaccines to catch up on" : "Vaccines due soon"}</Text>
          {vaccine.items.map((i) => (
            <Text key={i.id} style={styles.body}>{i.name}</Text>
          ))}
          <Text style={styles.sub}>
            {vaccine.overdue ? `Recommended from ${vaccine.dueDate}` : days === 0 ? "Due today" : `Due in ${days} ${days === 1 ? "day" : "days"}`}
          </Text>
          <Pressable
            testID="log-done-button"
            style={styles.link}
            onPress={() => router.push({ pathname: "/log-vaccine", params: { ids: vaccine.items.map((i) => i.id).join(",") } })}
            accessibilityRole="button"
            accessibilityLabel="Log done"
          >
            <Text style={styles.linkText}>Log done</Text>
          </Pressable>
        </View>
      )}
      {baby.show_leaps && content && (
        <View style={styles.card} testID="phase-card">
          <Text style={styles.cardTitle}>{content.phase.title}</Text>
          <Text style={styles.body}>{content.phase.summary}</Text>
          <Pressable
            testID="phase-toggle"
            style={styles.link}
            onPress={() => setPhaseOpen(!phaseOpen)}
            accessibilityRole="button"
            accessibilityState={{ expanded: phaseOpen }}
          >
            <Text style={styles.linkText}>What you might notice · Simple ways to support</Text>
          </Pressable>
          {phaseOpen && (
            <View>
              <Text style={styles.sub}>What you might notice</Text>
              {content.phase.notice.map((t) => (
                <Text key={t} style={styles.body}>{"\u2022 " + t}</Text>
              ))}
              <Text style={styles.sub}>Simple ways to support</Text>
              {content.phase.support.map((t) => (
                <Text key={t} style={styles.body}>{"\u2022 " + t}</Text>
              ))}
            </View>
          )}
        </View>
      )}
      {cards.length > 0 && (
        <View>
          <Text style={styles.section}>What to pay attention to</Text>
          {cards.map((c) => {
            const expanded = open === c.id;
            return (
              <View key={c.id} style={styles.card}>
                <Pressable
                  testID={`focus-card-${c.id}`}
                  onPress={() => setOpen(expanded ? null : c.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <Text style={styles.cardTitle}>{c.title}</Text>
                  <Text style={styles.body}>{c.preview}</Text>
                </Pressable>
                {expanded && (
                  <View>
                    <Text style={styles.body}>{c.detail}</Text>
                    <Pressable testID={`dismiss-${c.id}`} style={styles.link} onPress={() => dismiss(c)} accessibilityRole="button">
                      <Text style={styles.linkText}>Hide for this week</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
      <View style={styles.card} testID="recent-memory-section">
        {recent && (
          <Pressable
            testID="recent-memory"
            onPress={() => router.push({ pathname: "/compose", params: { id: recent.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Recent memory, ${recent.date}${recent.note ? `, ${recent.note}` : ""}${recent.audio ? ", voice note" : ""}`} // the label replaces the card text for VoiceOver, so it must carry the note
          >
            <Text style={styles.cardTitle}>Recent memory</Text>
            <Text style={styles.sub}>{recent.date}</Text>
            {recent.photos[0] && <Image source={{ uri: photoUri(recent.photos[0]) }} style={styles.memoryPhoto} accessibilityLabel="Memory photo" />}
            {!!recent.note && <Text style={styles.body} numberOfLines={2}>{recent.note}</Text>}
            {recent.audio && <Text testID="recent-voice" style={styles.sub}>🎙 Voice note</Text>}
          </Pressable>
        )}
        <Pressable
          testID="add-entry"
          style={styles.link}
          onPress={() => router.push("/compose")}
          accessibilityRole="button"
          accessibilityLabel="Add today's note"
        >
          <Text style={styles.linkText}>+ Add today&apos;s note</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  card: { backgroundColor: theme.white, borderRadius: 16, padding: 16, marginTop: 16 },
  cardTitle: { fontSize: 18, fontWeight: "600", color: theme.text, marginBottom: 4 },
  body: { fontSize: 15, color: theme.text, marginTop: 4, lineHeight: 21 },
  sub: { fontSize: 15, fontWeight: "600", color: theme.muted, marginTop: 12 },
  link: { marginTop: 12, minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 15, color: theme.muted, textDecorationLine: "underline" },
  section: { fontSize: 20, fontWeight: "700", color: theme.text, marginTop: 24 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  settings: { marginLeft: "auto", width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  name: { flexShrink: 1, fontSize: 28, fontWeight: "700", color: theme.text },
  pill: { backgroundColor: theme.secondary, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  memoryPhoto: { width: "100%", height: 160, borderRadius: 12, marginTop: 8 },
  pillText: { fontSize: 16, color: theme.text },
});
