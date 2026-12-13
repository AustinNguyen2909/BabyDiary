import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { addMonths, dayISO, MONTH_NAMES, monthGrid } from "@/lib/calendar";
import { monthSummary, type DaySummary } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { theme } from "@/theme";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PAD = 16;

export default function Calendar() {
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const today = todayISO();
  const [cur, setCur] = useState(() => ({ year: +today.slice(0, 4), month: +today.slice(5, 7) }));
  const [days, setDays] = useState<Map<string, DaySummary>>(new Map());
  const focused = useIsFocused();
  const { year, month } = cur;
  // Runs on mount too, same reason as Home: no focus event after onboarding's guard flip.
  useEffect(() => {
    let cancelled = false;
    monthSummary(db, dayISO(year, month, 1), dayISO(year, month, 31))
      .then((rows) => !cancelled && setDays(new Map(rows.map((r) => [r.date, r]))))
      .catch(() => {}); // an empty grid beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, focused, year, month]);
  if (!baby) return null;
  const idx = (y: number, m: number) => y * 12 + m;
  const canPrev = idx(year, month) > idx(+baby.birth_date.slice(0, 4), +baby.birth_date.slice(5, 7));
  const canNext = idx(year, month) < idx(+today.slice(0, 4), +today.slice(5, 7));
  const cell = Math.floor((width - PAD * 2) / 7);
  const go = (d: number) => setCur(addMonths(year, month, d));
  return (
    <View style={[styles.screen, { paddingTop: top + 16, paddingHorizontal: PAD }]}>
      <View style={styles.header}>
        <Pressable testID="cal-prev" disabled={!canPrev} onPress={() => go(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: !canPrev }} style={[styles.nav, !canPrev && styles.dim]}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text testID="cal-month-title" style={styles.title} accessibilityRole="header">{`${MONTH_NAMES[month - 1]} ${year}`}</Text>
        <Pressable testID="cal-next" disabled={!canNext} onPress={() => go(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Next month" accessibilityState={{ disabled: !canNext }} style={[styles.nav, !canNext && styles.dim]}>
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={[styles.weekday, { width: cell }]}>{w}</Text>
        ))}
      </View>
      {monthGrid(year, month).map((week, wi) => (
        <View key={wi} style={styles.row}>
          {week.map((date, ci) => {
            if (!date) return <View key={ci} style={{ width: cell, height: cell }} />;
            const s = days.get(date);
            const enabled = date <= today && date >= baby.birth_date;
            const dayNum = +date.slice(8);
            const label = `${MONTH_NAMES[month - 1]} ${dayNum}${s ? `, ${s.count} ${s.count === 1 ? "entry" : "entries"}` : ""}`;
            return (
              <Pressable
                key={date}
                testID={`cal-day-${date}`}
                disabled={!enabled}
                // shortcut: opens the composer for that date; Week 6 replaces this with day detail.
                onPress={() => router.push({ pathname: "/compose", params: { date } })}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled: !enabled }}
                style={[{ width: cell, height: cell }, styles.cell, date === today && styles.today]}
              >
                <Text style={[styles.day, !enabled && styles.muted]}>{dayNum}</Text>
                {s?.photo ? (
                  <Image testID={`cal-has-entry-${date}`} source={{ uri: photoUri(s.photo) }} style={styles.thumb} />
                ) : (
                  s && <View testID={`cal-has-entry-${date}`} style={styles.dot} />
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { fontSize: 22, fontWeight: "700", color: theme.text },
  nav: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  navText: { fontSize: 28, color: theme.text },
  dim: { opacity: 0.3 },
  row: { flexDirection: "row" },
  weekday: { textAlign: "center", fontSize: 13, color: theme.muted, marginBottom: 4 },
  cell: { alignItems: "center", justifyContent: "flex-start", paddingTop: 2, borderRadius: 12 },
  today: { backgroundColor: theme.white, borderWidth: 1, borderColor: theme.primary },
  day: { fontSize: 13, color: theme.text },
  muted: { color: theme.muted, opacity: 0.45 },
  thumb: { width: "70%", flex: 1, borderRadius: 6, marginBottom: 3, marginTop: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary, marginTop: 6 },
});
