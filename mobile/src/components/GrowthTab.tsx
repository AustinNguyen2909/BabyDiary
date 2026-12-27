import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

import { Button, Chip } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { chartPoints, fromMetric, listGrowth, MEASURES, unitKey, valueOf, type Growth, type Measure, type Units } from "@/lib/growth";
import { getUnits, setUnits } from "@/lib/growth-units";
import { cardShadow, makeStyles, radius, type, useTheme } from "@/theme";

const H = 200;
const PAD = 36;

/** The baby's own values over time. No reference curves, nothing is rated. */
export function GrowthTab({ babyId }: { babyId: string }) {
  const db = useSQLiteContext();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const focused = useIsFocused();
  const [rows, setRows] = useState<Growth[]>([]);
  const [units, setUnitsState] = useState<Units>(getUnits);
  const [measure, setMeasure] = useState<Measure>("weight");
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    listGrowth(db, babyId)
      .then((r) => !cancelled && setRows(r))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused]);

  const pick = (u: Units) => {
    setUnits(u);
    setUnitsState(u);
  };
  const num = new Intl.NumberFormat(lang);
  const label = (m: Measure, metric: number) => `${num.format(fromMetric(m, units, metric))} ${tr(`growth.unit.${unitKey(m, units)}`)}`;
  const { points, min, max } = chartPoints(rows, measure, units, width, H, PAD);
  const short = (d: string) => fmtDate(d, { month: "short", day: "numeric" });
  const path = points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Button testID="growth-add" variant="soft" icon="plus" label={tr("growth.add")} accessibilityLabel={tr("growth.add")} onPress={() => router.push("/growth-entry")} style={styles.add} />
        <View testID="growth-units" style={styles.row}>
          <Chip testID="growth-units-metric" label={tr("growth.metric")} selected={units === "metric"} onPress={() => pick("metric")} />
          <Chip testID="growth-units-imperial" label={tr("growth.imperial")} selected={units === "imperial"} onPress={() => pick("imperial")} />
        </View>
      </View>
      <View style={styles.row}>
        {MEASURES.map((m) => (
          <Chip key={m} testID={`growth-chart-${m}`} label={tr(`growth.${m}`)} selected={measure === m} onPress={() => setMeasure(m)} style={styles.part} />
        ))}
      </View>
      <View testID="growth-chart" style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {points.length === 0 ? (
          <Text style={styles.empty}>{tr("growth.chartEmpty")}</Text>
        ) : (
          width > 0 && (
            <Svg width={width} height={H} accessibilityLabel={tr("growth.chartLabel", { measure: tr(`growth.${measure}`) })}>
              <Line x1={PAD} y1={H - PAD} x2={width - PAD} y2={H - PAD} stroke={t.border} strokeWidth={1} />
              {points.length > 1 && <Path d={path} stroke={t.primary} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
              {points.map((p, i) => (
                <Circle key={i} cx={p.x} cy={p.y} r={4} fill={t.primary} />
              ))}
              {max === min ? (
                <SvgText x={4} y={H / 2 + 4} fontSize={11} fill={t.textMuted}>{num.format(max)}</SvgText>
              ) : (
                <>
                  <SvgText x={4} y={PAD + 4} fontSize={11} fill={t.textMuted}>{num.format(max)}</SvgText>
                  <SvgText x={4} y={H - PAD} fontSize={11} fill={t.textMuted}>{num.format(min)}</SvgText>
                </>
              )}
              <SvgText x={points[0].x} y={H - 10} fontSize={11} fill={t.textMuted} textAnchor={points.length > 1 ? "start" : "middle"}>{short(points[0].date)}</SvgText>
              {points.length > 1 && points[0].date !== points[points.length - 1].date && <SvgText x={points[points.length - 1].x} y={H - 10} fontSize={11} fill={t.textMuted} textAnchor="end">{short(points[points.length - 1].date)}</SvgText>}
            </Svg>
          )
        )}
      </View>
      {rows.length === 0 && <Text testID="growth-empty" style={styles.empty}>{tr("growth.empty")}</Text>}
      {rows.map((g) => {
        const when = fmtDate(g.date, { year: "numeric", month: "long", day: "numeric" });
        const values = MEASURES.flatMap((m) => {
          const v = valueOf(g, m);
          return v === null ? [] : [`${tr(`growth.${m}`)} ${label(m, v)}`];
        });
        return (
          <Pressable
            key={g.id}
            testID={`growth-row-${g.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${when}, ${values.join(", ")}${g.note ? `, ${g.note}` : ""}`}
            onPress={() => router.push({ pathname: "/growth-entry", params: { id: g.id } })}
            style={styles.card}
          >
            <Text style={styles.meta}>{when}</Text>
            {values.map((v) => (
              <Text key={v} style={styles.value}>{v}</Text>
            ))}
            {!!g.note && <Text style={styles.noteText}>{g.note}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  add: { minHeight: 48, paddingHorizontal: 14 },
  part: { flex: 1, paddingHorizontal: 8 },
  chart: { minHeight: H, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, justifyContent: "center", overflow: "hidden" },
  card: { gap: 4, minHeight: 48, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: 14, ...cardShadow(t) },
  meta: { ...type.caption, color: t.textMuted },
  value: { ...type.bodyMedium, ...type.num, color: t.text },
  noteText: { ...type.body, color: t.text },
  empty: { ...type.body, color: t.textMuted, textAlign: "center", padding: 24 },
}));
