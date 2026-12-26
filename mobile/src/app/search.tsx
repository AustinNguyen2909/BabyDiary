import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, Icon, Input, Select } from "@/components/ui";
import { fmtDate, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { MILESTONES } from "@/lib/compose";
import { CATEGORY_LABELS, searchEntries, type Category, type SearchEntry } from "@/lib/db";
import { traced, track } from "@/lib/monitoring";
import { photoUri } from "@/lib/photos";
import { filterEntries, monthsOfLife } from "@/lib/search";
import { cardShadow, catColor, makeStyles, radius, tint, type, useTheme, FONT } from "@/theme";

const CATS = Object.keys(CATEGORY_LABELS) as Category[];
const milestoneLabel = (tag: string) => {
  const ms = MILESTONES.find((x) => x.tag === tag);
  return ms ? tr(ms.key) : tag;
};

export default function SearchRoute() {
  const { baby } = useBaby();
  return baby ? <Search key={baby.id} birth={baby.birth_date} babyId={baby.id} /> : null;
}

function Search({ birth, babyId }: { birth: string; babyId: string }) {
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const focused = useIsFocused();
  const [rows, setRows] = useState<SearchEntry[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [age, setAge] = useState("any");
  const searched = useRef(false);
  const onQuery = (q: string) => {
    setQuery(q);
    if (searched.current || !q.trim()) return;
    searched.current = true;
    track("search_used");
  };
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    traced("search_query", () => searchEntries(db, babyId))
      .then((r) => !cancelled && setRows(r))
      .catch(() => {}); // an empty list beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused]);
  // Android draws edge to edge, so the keyboard covers the list instead of shrinking it: pad by its height so every result can scroll above it.
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const ageOptions = useMemo(() => {
    const last = monthsOfLife(birth, todayISO());
    return [{ value: "any", label: tr("search.anyAge") }, ...Array.from({ length: last + 1 }, (_, n) => ({ value: String(n), label: tr("age.month", { count: n }) }))];
  }, [birth]);
  const shown = useMemo(
    () => filterEntries(rows, { query, category, month: age === "any" ? null : +age, birth, label: milestoneLabel }),
    [rows, query, category, age, birth],
  );
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 20 + keyboard }]}
      data={shown}
      keyExtractor={(e) => e.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      ListHeaderComponent={
        <View style={styles.header}>
          <Pressable testID="search-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
            <Icon name="chevronLeft" size={20} color={t.text} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{tr("search.title")}</Text>
          <Input testID="search-input" value={query} onChangeText={onQuery} placeholder={tr("search.placeholder")} accessibilityLabel={tr("search.placeholder")} returnKeyType="search" autoCorrect={false} />
          <View style={styles.chips}>
            {(["all", ...CATS] as const).map((c) => (
              <Chip key={c} testID={`search-cat-${c}`} label={tr(c === "all" ? "cal.filterAll" : CATEGORY_LABELS[c])} selected={category === c} onPress={() => setCategory(c)} dot={c === "all" ? undefined : catColor(t, c)} />
            ))}
          </View>
          <Select testID="search-age" label={tr("search.age")} value={age} options={ageOptions} onChange={setAge} />
        </View>
      }
      ListEmptyComponent={<Text testID="search-empty" style={styles.empty}>{tr("search.empty")}</Text>}
      renderItem={({ item: e }) => {
        const color = catColor(t, e.category);
        const category = tr(CATEGORY_LABELS[e.category]);
        const tag = e.milestone_tag ? milestoneLabel(e.milestone_tag) : null;
        return (
          <Pressable
            testID={`search-result-${e.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${fmtDate(e.date, { year: "numeric", month: "long", day: "numeric" })}, ${category}${tag ? `, ${tag}` : ""}${e.note ? `, ${e.note}` : ""}`}
            onPress={() => router.push({ pathname: "/compose", params: { id: e.id } })}
            style={styles.card}
          >
            <View style={styles.main}>
              <Text style={styles.date}>{fmtDate(e.date, { year: "numeric", month: "short", day: "numeric" })}</Text>
              <View style={[styles.badge, { backgroundColor: tint(color) }]}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={styles.badgeText}>{category}{tag ? ` · ${tag}` : ""}</Text>
                {!!e.has_audio && <Icon name="mic" size={14} color={t.textMuted} />}
              </View>
              {!!e.note && <Text numberOfLines={2} style={styles.body}>{e.note}</Text>}
            </View>
            {e.photo && (
              <View style={styles.thumbWrap}>
                <Image source={{ uri: photoUri(e.photo) }} style={styles.thumb} />
                <View style={[StyleSheet.absoluteFill, styles.dim]} />
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 12 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  header: { gap: 12, marginBottom: 4 },
  title: { ...type.title, color: t.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: 14, ...cardShadow(t) },
  main: { flex: 1, gap: 8 },
  date: { ...type.caption, color: t.textMuted },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  badgeText: { flexShrink: 1, fontFamily: FONT, fontSize: 13, fontWeight: "600", color: t.text },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { ...type.body, color: t.text },
  thumbWrap: { width: 64, height: 64, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border },
  thumb: { width: "100%", height: "100%" },
  dim: { backgroundColor: t.photoDim },
  empty: { ...type.body, color: t.textMuted, textAlign: "center", paddingVertical: 24 },
}));
