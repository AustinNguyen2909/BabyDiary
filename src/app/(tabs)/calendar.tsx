import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, Icon } from "@/components/ui";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { addMonths, dayISO, MONTH_NAMES, monthGrid } from "@/lib/calendar";
import { monthSummary, type CalendarFilter, type DaySummary } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { cardShadow, makeStyles, radius, type, useTheme } from "@/theme";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PAD = 20;
const GRID_PAD = 14;
const FILTER_KEY = "calendar:filter";
const FILTERS: { value: CalendarFilter | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "milestone", label: "Milestones" },
  { value: "vaccine", label: "Vaccines" },
  { value: "health", label: "Growth / Health" },
  { value: "diary", label: "Diary" },
  { value: "photos", label: "With photos" },
];

export default function Calendar() {
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const today = todayISO();
  const [cur, setCur] = useState(() => ({ year: +today.slice(0, 4), month: +today.slice(5, 7) }));
  const [days, setDays] = useState<Map<string, DaySummary>>(new Map());
  const [filter, setFilter] = useState<CalendarFilter | "all">(() => {
    const v = Storage.getItemSync(FILTER_KEY);
    return FILTERS.some((f) => f.value === v) ? (v as CalendarFilter | "all") : "all";
  });
  const focused = useIsFocused();
  const { year, month } = cur;
  // Runs on mount too, same reason as Home: no focus event after onboarding's guard flip.
  useEffect(() => {
    let cancelled = false;
    monthSummary(db, dayISO(year, month, 1), dayISO(year, month, 31), filter === "all" ? undefined : filter)
      .then((rows) => !cancelled && setDays(new Map(rows.map((r) => [r.date, r]))))
      .catch(() => {}); // an empty grid beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, focused, year, month, filter]);
  if (!baby) return null;
  const idx = (y: number, m: number) => y * 12 + m;
  const canPrev = idx(year, month) > idx(+baby.birth_date.slice(0, 4), +baby.birth_date.slice(5, 7));
  const canNext = idx(year, month) < idx(+today.slice(0, 4), +today.slice(5, 7));
  const cell = Math.floor((width - PAD * 2 - GRID_PAD * 2 - 2) / 7);
  const go = (d: number) => setCur(addMonths(year, month, d));
  return (
    <View style={[styles.screen, { paddingTop: top + 16, paddingHorizontal: PAD }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>Monthly memory grid</Text>
          <Text testID="cal-month-title" style={styles.title} accessibilityRole="header">{`${MONTH_NAMES[month - 1]} ${year}`}</Text>
        </View>
        <Pressable testID="cal-prev" disabled={!canPrev} onPress={() => go(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: !canPrev }} style={[styles.nav, !canPrev && styles.dim]}>
          <Icon name="chevronLeft" size={20} color={t.text} />
        </Pressable>
        <Pressable testID="cal-next" disabled={!canNext} onPress={() => go(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Next month" accessibilityState={{ disabled: !canNext }} style={[styles.nav, !canNext && styles.dim]}>
          <Icon name="chevronRight" size={20} color={t.text} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filterRow}>
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            testID={`cal-filter-${f.value}`}
            accessibilityLabel={f.label}
            label={f.label}
            selected={filter === f.value}
            onPress={() => {
              Storage.setItemSync(FILTER_KEY, f.value);
              setFilter(f.value);
            }}
          />
        ))}
      </ScrollView>
      <View style={styles.grid}>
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
              const isToday = date === today;
              const dayNum = +date.slice(8);
              const label = `${MONTH_NAMES[month - 1]} ${dayNum}${s ? `, ${s.count} ${s.count === 1 ? "entry" : "entries"}` : ""}`;
              return (
                <Pressable
                  key={date}
                  testID={`cal-day-${date}`}
                  disabled={!enabled}
                  onPress={() => router.push({ pathname: "/day/[date]", params: { date } })}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ disabled: !enabled }}
                  style={[{ width: cell, height: cell }, styles.cell]}
                >
                  <View style={[styles.cellInner, isToday && styles.today, !enabled && styles.disabled]}>
                    {s?.photo ? (
                      <>
                        <Image testID={`cal-has-entry-${date}`} source={{ uri: photoUri(s.photo) }} style={styles.thumb} />
                        <View style={styles.numPill}>
                          <Text style={[styles.day, styles.onPhoto]}>{dayNum}</Text>
                        </View>
                      </>
                    ) : (
                      <>
                        <Text style={[styles.day, isToday && styles.todayText]}>{dayNum}</Text>
                        {s && <View testID={`cal-has-entry-${date}`} style={[styles.dot, isToday && styles.todayDot]} />}
                      </>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  headerText: { flex: 1, gap: 2 },
  eyebrow: { ...type.eyebrow, color: t.textMuted },
  title: { fontSize: 20, fontWeight: "700", lineHeight: 26, color: t.text, ...type.num },
  nav: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.3 },
  filters: { flexGrow: 0, marginBottom: 16, marginHorizontal: -PAD },
  filterRow: { gap: 8, paddingHorizontal: PAD },
  grid: { backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: GRID_PAD, ...cardShadow(t) },
  row: { flexDirection: "row" },
  weekday: { textAlign: "center", fontSize: 12, fontWeight: "600", color: t.textMuted, marginBottom: 8 },
  cell: { padding: 2 },
  cellInner: { flex: 1, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  today: { backgroundColor: t.primary },
  disabled: { opacity: 0.3 },
  day: { ...type.num, fontSize: 14, color: t.text },
  todayText: { color: t.onPrimary, fontWeight: "700" },
  thumb: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  numPill: { minWidth: 22, paddingHorizontal: 4, borderRadius: radius.pill, backgroundColor: t.scrim, alignItems: "center" },
  onPhoto: { color: t.onScrim, fontWeight: "600", fontSize: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.primary, marginTop: 3 },
  todayDot: { backgroundColor: t.onPrimary },
}));
