import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, Icon } from "@/components/ui";
import { fmtDate, fmtTime, lang, t as tr } from "@/i18n/device";
import { ageOn, formatAge, todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { loadSummary, PERIODS, periodOf, type Period, type Summary } from "@/lib/doctor-summary";
import { fromMetric, MEASURES, unitKey, valueOf } from "@/lib/growth";
import { getUnits } from "@/lib/growth-units";
import { dateOfAt } from "@/lib/health";
import { track } from "@/lib/monitoring";
import { scheduleFor } from "@/lib/vaccines";
import { FONT, makeStyles, radius, useTheme } from "@/theme";

const long = { year: "numeric", month: "long", day: "numeric" } as const;

/** Facts and dates as typed, for showing on the phone. No interpretation, no flags. */
export default function DoctorSummary() {
  const db = useSQLiteContext();
  const { baby } = useBaby();
  const { top, bottom } = useSafeAreaInsets();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const [days, setDays] = useState<Period>(30);
  const [data, setData] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);
  const babyId = baby?.id;
  const today = todayISO();
  useEffect(() => track("doctor_summary_opened"), []);
  const { from, to } = periodOf(today, days);
  useEffect(() => {
    if (!babyId) return;
    let cancelled = false;
    loadSummary(db, babyId, from, to)
      .then((s) => {
        if (cancelled) return;
        setData(s);
        setFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setData(null); // never show "Nothing recorded" to a doctor when we just couldn't read
        setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [db, babyId, from, to]);
  if (!baby) return null;

  const units = getUnits();
  const num = new Intl.NumberFormat(lang);
  const names = new Map((scheduleFor(baby.country, lang)?.items ?? []).map((i) => [i.id, i.name]));
  const section = (testID: string, title: string, lines: { key: string; text: string; sub?: string | null }[]) => (
    <View testID={testID} style={styles.section}>
      <Text accessibilityRole="header" style={styles.h2}>{title}</Text>
      {lines.length === 0 ? (
        <Text style={styles.muted}>{tr("summary.nothing")}</Text>
      ) : (
        lines.map((l) => (
          <View key={l.key} style={styles.line}>
            <Text style={styles.text}>{l.text}</Text>
            {!!l.sub && <Text style={styles.text}>{l.sub}</Text>}
          </View>
        ))
      )}
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 24 }]}>
      <Pressable testID="summary-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Icon name="chevronLeft" size={20} color={t.text} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.h1}>{baby.name}</Text>
      <Text style={styles.text}>{formatAge(ageOn(baby.birth_date, today), lang)}</Text>
      <View style={styles.chips}>
        {PERIODS.map((n) => (
          <Chip key={n} testID={`summary-${n}`} label={tr("summary.days", { count: n })} selected={days === n} onPress={() => setDays(n)} />
        ))}
      </View>
      <Text style={styles.muted}>{tr("summary.range", { from: fmtDate(from, long), to: fmtDate(to, long) })}</Text>
      {failed && <Text testID="summary-error" style={styles.text}>{tr("summary.loadError")}</Text>}
      {data && (
        <>
          {section("summary-health", tr("health.title"), data.health.map((h) => ({
            key: h.id,
            text: `${fmtDate(h.at.slice(0, 10), long)}, ${fmtTime(dateOfAt(h.at))} · ${tr(`health.${h.kind}`)}`,
            sub: [h.kind === "temperature" && h.temp_c !== null ? tr("health.tempValue", { value: num.format(h.temp_c) }) : h.text, h.note].filter(Boolean).join("\n"),
          })))}
          {section("summary-growth", tr("growth.title"), data.growth.map((g) => ({
            key: g.id,
            text: fmtDate(g.date, long),
            sub: MEASURES.flatMap((m) => {
              const v = valueOf(g, m);
              return v === null ? [] : [`${tr(`growth.${m}`)} ${num.format(fromMetric(m, units, v))} ${tr(`growth.unit.${unitKey(m, units)}`)}`];
            }).concat(g.note ? [g.note] : []).join("\n"),
          })))}
          {section("summary-foods", tr("summary.foods"), data.foods.map((f) => ({ key: f.id, text: `${f.name}, ${fmtDate(f.first_date, long)}`, sub: f.note })))}
          {section("summary-vaccines", tr("summary.vaccines"), data.vaccines.map((v) => ({ key: v.schedule_item_id, text: `${names.get(v.schedule_item_id) ?? tr("cat.vaccine")}, ${fmtDate(v.done_date, long)}`, sub: v.note })))}
        </>
      )}
    </ScrollView>
  );
}

// Bigger than the other screens on purpose; still scales with the system font size.
const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 10 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  h1: { fontFamily: FONT, fontSize: 34, fontWeight: "700", lineHeight: 42, color: t.text },
  h2: { fontFamily: FONT, fontSize: 26, fontWeight: "700", lineHeight: 34, color: t.text },
  text: { fontFamily: FONT, fontSize: 22, fontWeight: "400", lineHeight: 31, color: t.text },
  muted: { fontFamily: FONT, fontSize: 20, fontWeight: "400", lineHeight: 28, color: t.textMuted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 4 },
  section: { gap: 10, marginTop: 20 },
  line: { gap: 2, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: t.border },
}));
