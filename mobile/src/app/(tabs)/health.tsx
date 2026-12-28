import { router, useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, SectionList, Text, View } from "react-native";

import { GrowthTab } from "@/components/GrowthTab";
import { TabHeader } from "@/components/Header";
import { useTabBarSpace } from "@/components/TabBar";
import { Button, Chip, Icon } from "@/components/ui";
import { fmtDate, fmtTime, lang, t as tr } from "@/i18n/device";
import { listFood, type Food } from "@/lib/food";
import { useBaby } from "@/lib/baby-context";
import { dateOfAt, groupByDay, HEALTH_KINDS, KIND_ICON, listHealth, listHealthDay, type HealthItem } from "@/lib/health";
import { cardShadow, makeStyles, radius, type, useTheme } from "@/theme";

// Three tabs: Log, Foods, Growth. Vaccines join as another section later.
type Tab = "log" | "foods" | "growth";
const TABS: Tab[] = ["log", "foods", "growth"];

export default function HealthRoute() {
  const { baby } = useBaby();
  return baby ? <Health key={baby.id} babyId={baby.id} /> : null;
}

function Health({ babyId }: { babyId: string }) {
  const db = useSQLiteContext();
  const space = useTabBarSpace();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const focused = useIsFocused();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [tab, setTab] = useState<Tab>("log");
  const active: Tab = date ? "log" : tab; // a day filter always shows the log
  const [items, setItems] = useState<HealthItem[]>([]);
  const [foods, setFoods] = useState<Food[]>([]);
  const [onlyReaction, setOnlyReaction] = useState(false);
  // The day filter ends when the user leaves this tab. A form or summary opened above the tabs keeps it: Health stays
  // the tabs' focused route. A state listener, not blur: the tab can also change while a form is on top (reminder tap).
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener("state", () => {
        const s = navigation.getState();
        const own = s?.routes.find((r) => r.name === "health");
        if (s && s.routes[s.index].name !== "health" && (own?.params as { date?: string } | undefined)?.date) navigation.setParams({ date: "" } as never);
      }),
    [navigation],
  );
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    (date ? listHealthDay(db, babyId, date) : listHealth(db, babyId))
      .then((r) => !cancelled && setItems(r))
      .catch(() => {}); // an empty list beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused, date]);
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    listFood(db, babyId, onlyReaction)
      .then((r) => !cancelled && setFoods(r))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused, onlyReaction]);
  const sections = groupByDay(items).map((g) => ({ date: g.date, data: g.items }));
  const num = new Intl.NumberFormat(lang);
  return (
    <View style={styles.screen}>
      <TabHeader />
      <SectionList
        style={styles.list}
        contentContainerStyle={[styles.content, { paddingBottom: space }]}
        sections={active === "log" ? sections : []}
        keyExtractor={(h) => h.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button testID="health-doctor-summary" variant="secondary" icon="health" label={tr("summary.open")} accessibilityLabel={tr("summary.open")} onPress={() => router.push("/doctor-summary")} style={styles.add} />
            <View style={styles.split}>
              {TABS.map((k) => (
                <Chip
                  key={k}
                  testID={`health-tab-${k}`}
                  label={tr(`health.tab.${k}`)}
                  selected={active === k}
                  style={styles.part}
                  onPress={() => {
                    setTab(k);
                    if (date) router.setParams({ date: "" });
                  }}
                />
              ))}
            </View>
            {active === "log" && (
            <View style={styles.adds}>
              {HEALTH_KINDS.map((k) => (
                <Button
                  key={k}
                  testID={`health-add-${k}`}
                  variant="soft"
                  icon={KIND_ICON[k]}
                  label={tr(`health.${k}`)}
                  accessibilityLabel={`${tr("health.add")}: ${tr(`health.${k}`)}`}
                  onPress={() => router.push({ pathname: "/health-entry", params: { kind: k } })}
                  style={styles.kind}
                />
              ))}
            </View>
            )}
            {date && (
              <View style={styles.adds}>
                <Text style={styles.day}>{fmtDate(date, { year: "numeric", month: "long", day: "numeric" })}</Text>
                <Chip testID="health-all-days" label={tr("health.allDays")} selected={false} onPress={() => router.setParams({ date: "" })} />
              </View>
            )}
          </View>
        }
        ListFooterComponent={
          active === "growth" ? <GrowthTab babyId={babyId} /> : active === "log" ? undefined : (
            <View style={styles.foods}>
              <Text accessibilityRole="header" style={styles.day}>{tr("food.title")}</Text>
              <View style={[styles.split, styles.aboveCards]}>
                <Button testID="food-add" variant="soft" icon="plus" label={tr("food.add")} accessibilityLabel={tr("food.add")} onPress={() => router.push("/food-entry")} style={[styles.add, styles.part]} />
                <Chip testID="food-filter-reaction" label={tr("food.reaction")} selected={onlyReaction} onPress={() => setOnlyReaction((v) => !v)} style={styles.part} />
              </View>
              {foods.length === 0 && <Text testID="food-empty" style={styles.empty}>{tr(onlyReaction ? "food.emptyReaction" : "food.empty")}</Text>}
              {foods.map((f) => {
                const when = fmtDate(f.first_date, { year: "numeric", month: "long", day: "numeric" });
                return (
                  <Pressable
                    key={f.id}
                    testID={`food-row-${f.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${f.name}, ${when}${f.reaction ? `, ${tr("food.reaction")}` : ""}${f.note ? `, ${f.note}` : ""}`}
                    onPress={() => router.push({ pathname: "/food-entry", params: { id: f.id } })}
                    style={styles.card}
                  >
                    <View style={styles.body}>
                      <Text style={styles.value}>{f.name}</Text>
                      <Text style={styles.meta}>{f.reaction ? `${when} · ${tr("food.reaction")}` : when}</Text>
                      {!!f.note && <Text style={styles.noteText}>{f.note}</Text>}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )
        }
        ListEmptyComponent={active === "log" ? <Text testID="health-empty" style={styles.empty}>{tr("health.empty")}</Text> : undefined}
        renderSectionHeader={({ section }) => (
          <Text style={styles.day}>{fmtDate(section.date, { weekday: "short", year: "numeric", month: "long", day: "numeric" })}</Text>
        )}
        renderItem={({ item: h }) => {
          const label = tr(`health.${h.kind}`);
          const value = h.kind === "temperature" && h.temp_c !== null ? tr("health.tempValue", { value: num.format(h.temp_c) }) : h.text;
          const time = fmtTime(dateOfAt(h.at));
          return (
            <Pressable
              testID={`health-row-${h.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${time}${value ? `, ${value}` : ""}${h.note ? `, ${h.note}` : ""}`}
              onPress={() => router.push({ pathname: "/health-entry", params: { id: h.id } })}
              style={styles.card}
            >
              <View style={styles.icon}>
                <Icon name={KIND_ICON[h.kind]} size={20} color={t.textMuted} />
              </View>
              <View style={styles.body}>
                <Text style={styles.meta}>{label} · {time}</Text>
                {!!value && <Text style={styles.value}>{value}</Text>}
                {!!h.note && <Text style={styles.noteText}>{h.note}</Text>}
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  list: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8 },
  header: { gap: 12, marginBottom: 8 },
  adds: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  add: { minHeight: 48, paddingHorizontal: 14 },
  split: { flexDirection: "row", gap: 8 },
  aboveCards: { marginBottom: 16 },
  part: { flex: 1, paddingHorizontal: 8 },
  kind: { minHeight: 48, paddingHorizontal: 12, flexBasis: "45%", flexGrow: 1 }, // two per row
  day: { ...type.section, color: t.text, marginTop: 16, marginBottom: 8 },
  card: { flexDirection: "row", gap: 12, minHeight: 48, marginBottom: 8, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: 14, ...cardShadow(t) },
  icon: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 4 },
  meta: { ...type.caption, fontVariant: ["tabular-nums"], color: t.textMuted },
  value: { ...type.bodyMedium, color: t.text },
  noteText: { ...type.body, color: t.text },
  foods: { marginTop: 8 }, // cards carry their own marginBottom
  empty: { ...type.body, color: t.textMuted, textAlign: "center", paddingVertical: 24 },
}));
