import Storage from "expo-sqlite/kv-store";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { currentWeek, formatAge, pillAge, todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { weekContent, type FocusCard } from "@/lib/weeks";
import { theme } from "@/theme";

const KEY = "agePill:adjusted";

export default function Home() {
  const { baby } = useBaby();
  const { top } = useSafeAreaInsets();
  const [open, setOpen] = useState<string | null>(null);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [showAdjusted, setShowAdjusted] = useState(() => Storage.getItemSync(KEY) === "1");
  if (!baby) return null;
  const { age, adjusted, eligible } = pillAge(baby.birth_date, baby.due_date, showAdjusted, todayISO());
  const text = (adjusted ? "Adjusted: " : "") + formatAge(age);
  const toggle = () => {
    Storage.setItemSync(KEY, showAdjusted ? "0" : "1");
    setShowAdjusted(!showAdjusted);
  };
  const week = currentWeek(adjusted ? baby.due_date! : baby.birth_date, todayISO());
  const content = weekContent(week);
  const key = (c: FocusCard) => `dismissed:${week}:${c.id}`;
  const cards = content?.focusCards.filter((c) => !dismissed.includes(key(c)) && Storage.getItemSync(key(c)) !== "1") ?? [];
  const dismiss = (c: FocusCard) => {
    Storage.setItemSync(key(c), "1");
    setDismissed((d) => [...d, key(c)]); // state, not just kv-store, so React Compiler sees the change
    setOpen(null);
  };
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
      </View>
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
  name: { flexShrink: 1, fontSize: 28, fontWeight: "700", color: theme.text },
  pill: { backgroundColor: theme.secondary, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontSize: 16, color: theme.text },
});
