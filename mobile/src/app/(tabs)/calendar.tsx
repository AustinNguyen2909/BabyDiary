import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, Icon } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { weekdayNames, type TKey } from "@/i18n";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { addMonths, dayISO, monthGrid } from "@/lib/calendar";
import { CATEGORY_LABELS, monthSummary, type CalendarFilter, type DaySummary } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { cardShadow, catColor, makeStyles, radius, type, useTheme, FONT } from "@/theme";

const PAD = 20;
const GRID_PAD = 14;
const CATS = Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[];
const FILTER_KEY = "calendar:filter";
const FILTERS = [
  { value: "all", label: "cal.filterAll" },
  { value: "milestone", label: "cal.filterMilestone" },
  { value: "vaccine", label: "cal.filterVaccine" },
  { value: "health", label: "cal.filterHealth" },
  { value: "diary", label: "cal.filterDiary" },
  { value: "photos", label: "cal.filterPhotos" },
] as const satisfies { value: CalendarFilter | "all"; label: TKey }[];

export default function CalendarRoute() {
  const { baby } = useBaby();
  return baby ? <Calendar key={baby.id} /> : null; // remount per baby: never one frame of the previous baby's month
}

function Calendar() {
  const WEEKDAYS = weekdayNames(lang);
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
  const babyId = baby?.id;
  useEffect(() => {
    if (!babyId) return;
    let cancelled = false;
    monthSummary(db, babyId, dayISO(year, month, 1), dayISO(year, month, 31), filter === "all" ? undefined : filter)
      .then((rows) => !cancelled && setDays(new Map(rows.map((r) => [r.date, r]))))
      .catch(() => {}); // an empty grid beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused, year, month, filter]);
  if (!baby) return null;
  const idx = (y: number, m: number) => y * 12 + m;
  const canPrev = idx(year, month) > idx(+baby.birth_date.slice(0, 4), +baby.birth_date.slice(5, 7));
  const canNext = idx(year, month) < idx(+today.slice(0, 4), +today.slice(5, 7));
  const cell = Math.floor((width - PAD * 2 - GRID_PAD * 2 - 2) / 7);
  const go = (d: number) => setCur(addMonths(year, month, d));
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: top + 16, paddingHorizontal: PAD, paddingBottom: 24 }}>
      <View style={styles.topRow}>
        <Text style={[styles.eyebrow, styles.grow]}>{tr("cal.eyebrow")}</Text>
        <Pressable testID="open-search" onPress={() => router.push("/search")} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("search.open")} style={styles.search}>
          <Icon name="search" size={20} color={t.text} />
        </Pressable>
        <Pressable testID="open-firsts" onPress={() => router.push("/firsts")} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("firsts.open")} style={styles.search}>
          <Icon name="star" size={20} color={t.text} />
        </Pressable>
      </View>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text testID="cal-month-title" style={styles.title} accessibilityRole="header">{fmtDate(dayISO(year, month, 1), { month: "long", year: "numeric" })}</Text>
        </View>
        <Pressable testID="cal-prev" disabled={!canPrev} onPress={() => go(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("cal.prev")} accessibilityState={{ disabled: !canPrev }} style={[styles.nav, !canPrev && styles.dim]}>
          <Icon name="chevronLeft" size={20} color={t.text} />
        </Pressable>
        <Pressable testID="cal-next" disabled={!canNext} onPress={() => go(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("cal.next")} accessibilityState={{ disabled: !canNext }} style={[styles.nav, !canNext && styles.dim]}>
          <Icon name="chevronRight" size={20} color={t.text} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filterRow}>
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            testID={`cal-filter-${f.value}`}
            accessibilityLabel={tr(f.label)}
            label={tr(f.label)}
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
          {WEEKDAYS.map((w, wi) => (
            <Text key={wi} style={[styles.weekday, { width: cell }]}>{w}</Text>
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
              const label = fmtDate(date, { month: "long", day: "numeric" }) + (s ? `, ${tr("cal.entries", { count: s.count })}` : "");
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
                        <View pointerEvents="none" style={styles.veil} />
                        <View style={styles.numPill}>
                          <Text style={[styles.day, styles.onPhoto]}>{dayNum}</Text>
                        </View>
                      </>
                    ) : (
                      <>
                        <Text style={[styles.day, isToday && styles.todayText]}>{dayNum}</Text>
                        {s && (
                          <View testID={`cal-has-entry-${date}`} style={styles.dots}>
                            {s.categories.slice(0, 4).map((c) => (
                              <View key={c} style={[styles.dot, { backgroundColor: isToday ? t.onPrimary : catColor(t, c) }]} />
                            ))}
                          </View>
                        )}
                      </>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={styles.legend}>
          {CATS.map((c) => (
            <View key={c} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: catColor(t, c) }]} />
              <Text style={styles.legendText}>{tr(CATEGORY_LABELS[c])}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  topRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  grow: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  headerText: { flex: 1, gap: 2 },
  eyebrow: { ...type.eyebrow, color: t.textMuted },
  title: { fontSize: 20, fontWeight: "700", lineHeight: 26, color: t.text, ...type.num },
  nav: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  search: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.3 },
  filters: { flexGrow: 0, marginBottom: 16, marginHorizontal: -PAD },
  filterRow: { gap: 8, paddingHorizontal: PAD },
  grid: { backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: GRID_PAD, ...cardShadow(t) },
  row: { flexDirection: "row" },
  weekday: { textAlign: "center", fontFamily: FONT, fontSize: 12, fontWeight: "600", color: t.textMuted, marginBottom: 8 },
  cell: { padding: 2 },
  cellInner: { flex: 1, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  today: { backgroundColor: t.primary },
  disabled: { opacity: 0.3 },
  day: { ...type.num, fontSize: 14, color: t.text },
  todayText: { color: t.onPrimary, fontWeight: "700" },
  thumb: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  numPill: { minWidth: 22, paddingHorizontal: 4, borderRadius: radius.pill, backgroundColor: t.scrim, alignItems: "center" },
  onPhoto: { color: t.onScrim, fontWeight: "600", fontFamily: FONT, fontSize: 12 },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: t.photoDim },
  dots: { flexDirection: "row", gap: 3, marginTop: 3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6, marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.border },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { ...type.caption, color: t.textMuted },
}));
