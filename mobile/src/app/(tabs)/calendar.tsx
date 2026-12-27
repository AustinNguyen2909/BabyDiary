import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { memo, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { TabHeader } from "@/components/Header";
import { useTabBarSpace } from "@/components/TabBar";
import { Icon, Select } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { weekdayNames, type TKey } from "@/i18n";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { conceptionDate, dayISO, earliestEntryDate, isBirthday, monthGrid, monthHeight, monthRange, monthTitleHeight, vaccineDays } from "@/lib/calendar";
import { getDoneVaccineIds, monthSummary, type CalendarFilter, type DaySummary } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { scheduleFor } from "@/lib/vaccines";
import { catColor, makeStyles, radius, type, useTheme, FONT } from "@/theme";

const PAD = 20;
const FILTER_KEY = "calendar:filter";
const FILTERS = [
  { value: "all", label: "cal.filterAll" },
  { value: "milestone", label: "cal.filterMilestone" },
  { value: "vaccine", label: "cal.filterVaccine" },
  { value: "health", label: "cal.filterHealth" },
  { value: "diary", label: "cal.filterDiary" },
  { value: "photos", label: "cal.filterPhotos" },
] as const satisfies { value: CalendarFilter | "all"; label: TKey }[];
const DOTTED = ["milestone", "vaccine", "health", "diary"] as const;

export default function CalendarRoute() {
  const { baby } = useBaby();
  return baby ? <Calendar key={baby.id} /> : null; // remount per baby: never one frame of the previous baby's month
}

function Calendar() {
  const WEEKDAYS = weekdayNames(lang);
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const space = useTabBarSpace();
  const { width, fontScale } = useWindowDimensions();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const today = todayISO();
  const [days, setDays] = useState<Map<string, DaySummary>>(new Map());
  const [doneIds, setDoneIds] = useState<Set<string> | null>(null);
  const [filter, setFilter] = useState<CalendarFilter | "all">(() => {
    const v = Storage.getItemSync(FILTER_KEY);
    return FILTERS.some((f) => f.value === v) ? (v as CalendarFilter | "all") : "all";
  });
  const focused = useIsFocused();
  // Runs on mount too, same reason as Home: no focus event after onboarding's guard flip.
  const babyId = baby?.id;
  const birth = baby?.birth_date;
  useEffect(() => {
    if (!babyId || !birth) return;
    let cancelled = false;
    const months = monthRange(birth, today);
    const first = months[0];
    const last = months[months.length - 1];
    monthSummary(db, babyId, dayISO(first.year, first.month, 1), dayISO(last.year, last.month, 31), filter === "all" ? undefined : filter)
      .then((rows) => !cancelled && setDays(new Map(rows.map((r) => [r.date, r]))))
      .catch(() => {}); // an empty grid beats an error prompt
    getDoneVaccineIds(db, babyId)
      .then((ids) => !cancelled && setDoneIds(ids))
      .catch(() => {}); // no vaccine marks beats wrong ones
    return () => {
      cancelled = true;
    };
  }, [db, babyId, birth, today, focused, filter]);
  if (!baby) return null;
  const months = monthRange(baby.birth_date, today);
  const cell = Math.floor((width - PAD * 2) / 7);
  const titleHeight = monthTitleHeight(fontScale);
  const layouts: { length: number; offset: number; index: number }[] = [];
  months.forEach((m, index) => {
    const prev = layouts[index - 1];
    layouts.push({ length: monthHeight(monthGrid(m.year, m.month).length, cell, fontScale), offset: prev ? prev.offset + prev.length : 0, index });
  });
  const schedule = scheduleFor(baby.country);
  const vaccines = schedule && doneIds ? vaccineDays(baby.birth_date, schedule.items, doneIds, today) : null;
  return (
    <View style={styles.screen}>
      <TabHeader
        right={
          <>
            <Select
              testID="cal-filter"
              icon="filter"
              label={tr("cal.filter")}
              value={filter}
              options={FILTERS.map((f) => {
                const c = DOTTED.find((x) => x === f.value);
                return { value: f.value, label: tr(f.label), dot: c && catColor(t, c) };
              })}
              onChange={(v) => {
                Storage.setItemSync(FILTER_KEY, v);
                setFilter(v);
              }}
            />
            <Pressable testID="open-search" onPress={() => router.push("/search")} accessibilityRole="button" accessibilityLabel={tr("search.open")} style={styles.search}>
              <Icon name="search" size={20} color={t.text} />
            </Pressable>
            <Pressable testID="open-firsts" onPress={() => router.push("/firsts")} accessibilityRole="button" accessibilityLabel={tr("firsts.open")} style={styles.search}>
              <Icon name="star" size={20} color={t.text} />
            </Pressable>
          </>
        }
      />
      <View style={styles.weekdays}>
        {WEEKDAYS.map((w, wi) => (
          <Text key={wi} style={[styles.weekday, { width: cell }]}>{w}</Text>
        ))}
      </View>
      <FlatList
        data={months}
        keyExtractor={(m) => dayISO(m.year, m.month, 1)}
        initialScrollIndex={months.length - 2} // the current month; next month is last
        getItemLayout={(_, index) => layouts[index]}
        contentContainerStyle={{ paddingBottom: space }}
        renderItem={({ item }) => (
          <Month
            year={item.year}
            month={item.month}
            cell={cell}
            titleHeight={titleHeight}
            today={today}
            birth={baby.birth_date}
            due={baby.due_date}
            name={baby.name}
            days={days}
            vaccines={vaccines}
          />
        )}
      />
    </View>
  );
}

type MonthProps = {
  year: number;
  month: number;
  cell: number;
  titleHeight: number;
  today: string;
  birth: string;
  due: string | null;
  name: string;
  days: Map<string, DaySummary>;
  vaccines: Map<string, unknown> | null;
};

// Memoized so scrolling doesn't re-render mounted months; theme changes still arrive through the hooks.
const Month = memo(function Month({ year, month, cell, titleHeight, today, birth, due, name, days, vaccines }: MonthProps) {
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const earliest = earliestEntryDate(birth);
  const conception = conceptionDate(birth, due);
  return (
    <View>
      <View style={[styles.monthTitle, { height: titleHeight }]}>
        <Text testID={`cal-month-${dayISO(year, month, 1).slice(0, 7)}`} style={styles.title} numberOfLines={1} accessibilityRole="header">
          {fmtDate(dayISO(year, month, 1), { month: "long", year: "numeric" })}
        </Text>
      </View>
      {monthGrid(year, month).map((week, wi) => (
        <View key={wi} style={[styles.row, { height: cell }]}>
          {week.map((date, ci) => {
            if (!date) return <View key={ci} style={{ width: cell, height: cell }} />;
            const s = days.get(date);
            const vaccine = !!vaccines?.has(date);
            const birthday = isBirthday(birth, date);
            const conceived = date === conception && date >= earliest;
            const enabled = (date >= earliest && date <= today) || vaccine;
            const isToday = date === today;
            const dayNum = +date.slice(8);
            const off = !enabled && styles.disabled; // dims the day, never its cake or other marker
            const label = [
              fmtDate(date, { month: "long", day: "numeric" }),
              birthday && tr("cal.birthday", { name }),
              conceived && tr("cal.conception"),
              vaccine && tr("cal.vaccineDue"),
              s && tr("cal.entries", { count: s.count }),
            ].filter(Boolean).join(", ");
            const dots = s && (
              <View testID={`cal-has-entry-${date}`} style={[styles.dots, birthday && styles.birthdayDots, off]}>
                {s.categories.slice(0, 4).map((c) => (
                  <View key={c} style={[styles.dot, { backgroundColor: isToday ? t.onPrimary : catColor(t, c) }]} />
                ))}
              </View>
            );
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
                <View style={[styles.cellInner, isToday && styles.today]}>
                  {birthday ? (
                    <>
                      <Icon name="cake" size={20} color={isToday ? t.onPrimary : t.onPrimarySoft} />
                      <Text maxFontSizeMultiplier={1.2} style={[styles.birthdayNum, isToday && styles.todayText, off]}>{dayNum}</Text>
                      {dots}
                    </>
                  ) : s?.photo ? (
                    <>
                      <Image testID={`cal-has-entry-${date}`} source={{ uri: photoUri(s.photo) }} style={[styles.thumb, off]} />
                      <View pointerEvents="none" style={styles.veil} />
                      <View style={styles.numPill}>
                        <Text maxFontSizeMultiplier={1.5} style={[styles.day, styles.onPhoto]}>{dayNum}</Text>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text maxFontSizeMultiplier={1.5} style={[styles.day, isToday && styles.todayText, off]}>{dayNum}</Text>
                      {dots}
                    </>
                  )}
                </View>
                {conceived && (
                  <View style={[styles.mark, styles.markLeft]}>
                    <Icon name="heart" size={14} color={t.onSecondarySoft} />
                  </View>
                )}
                {vaccine && (
                  <View style={[styles.mark, styles.markRight]}>
                    <Icon name="syringe" size={14} color={t.catVaccine} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  search: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  weekdays: { flexDirection: "row", justifyContent: "center", paddingHorizontal: PAD, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  weekday: { textAlign: "center", fontFamily: FONT, fontSize: 12, fontWeight: "600", color: t.textMuted },
  monthTitle: { justifyContent: "flex-end", paddingHorizontal: PAD, paddingBottom: 4 },
  title: { fontSize: 20, fontWeight: "700", lineHeight: 26, color: t.text, ...type.num },
  row: { flexDirection: "row", justifyContent: "center" },
  cell: { padding: 2 },
  cellInner: { flex: 1, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  today: { backgroundColor: t.primary },
  disabled: { opacity: 0.3 },
  day: { ...type.num, fontSize: 14, color: t.text },
  todayText: { color: t.onPrimary, fontWeight: "700" },
  birthdayNum: { ...type.num, fontSize: 10, lineHeight: 12, color: t.text },
  thumb: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  numPill: { minWidth: 22, paddingHorizontal: 4, borderRadius: radius.pill, backgroundColor: t.scrim, alignItems: "center" },
  onPhoto: { color: t.onScrim, fontWeight: "600", fontFamily: FONT, fontSize: 12 },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: t.photoDim },
  dots: { flexDirection: "row", gap: 3, marginTop: 3 },
  birthdayDots: { marginTop: 0 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  mark: { position: "absolute", top: 0, width: 20, height: 20, borderRadius: 10, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  markLeft: { left: 0 },
  markRight: { right: 0 },
}));
