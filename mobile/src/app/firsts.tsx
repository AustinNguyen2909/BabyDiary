import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { ageOn, daysBetween, formatAge } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { MILESTONES } from "@/lib/compose";
import { CATEGORY_LABELS, searchEntries, type SearchEntry } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { cardShadow, makeStyles, radius, type, useTheme } from "@/theme";

export default function FirstsRoute() {
  const { baby } = useBaby();
  return baby ? <Firsts key={baby.id} birth={baby.birth_date} babyId={baby.id} /> : null;
}

function Firsts({ birth, babyId }: { birth: string; babyId: string }) {
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const focused = useIsFocused();
  const [rows, setRows] = useState<SearchEntry[]>([]);
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    searchEntries(db, babyId)
      .then((r) => !cancelled && setRows(r.filter((e) => e.category === "milestone").reverse())) // query is newest first
      .catch(() => {}); // an empty list beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused]);
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 20 }]}
      data={rows}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Pressable testID="firsts-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
            <Icon name="chevronLeft" size={20} color={t.text} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{tr("firsts.title")}</Text>
        </View>
      }
      ListEmptyComponent={<Text testID="firsts-empty" style={styles.empty}>{tr("firsts.empty")}</Text>}
      renderItem={({ item: e, index }) => {
        const ms = e.milestone_tag ? MILESTONES.find((x) => x.tag === e.milestone_tag) : undefined;
        const label = e.milestone_tag ? (ms ? tr(ms.key) : e.milestone_tag) : tr(CATEGORY_LABELS.milestone);
        const date = fmtDate(e.date, { year: "numeric", month: "long", day: "numeric" });
        const age = daysBetween(birth, e.date) >= 0 ? formatAge(ageOn(birth, e.date), lang) : null;
        return (
          <View style={styles.row}>
            <View style={styles.rail}>
              {rows.length > 1 && <View style={[styles.line, index === 0 && styles.lineFirst, index === rows.length - 1 && styles.lineLast]} />}
              <View style={styles.dot} />
            </View>
            <Pressable
              testID={`first-${e.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${date}${age ? `, ${age}` : ""}${e.note ? `, ${e.note}` : ""}`}
              onPress={() => router.push({ pathname: "/compose", params: { id: e.id } })}
              style={styles.card}
            >
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.meta}>{age ? `${date} · ${age}` : date}</Text>
              {e.photo && (
                <View style={styles.photoWrap}>
                  <Image source={{ uri: photoUri(e.photo) }} style={styles.photo} />
                  <View style={[StyleSheet.absoluteFill, styles.veil]} />
                </View>
              )}
              {!!e.note && <Text numberOfLines={2} style={styles.body}>{e.note}</Text>}
            </Pressable>
          </View>
        );
      }}
    />
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  content: { paddingHorizontal: 20 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  header: { gap: 12, marginBottom: 16 },
  title: { ...type.title, color: t.text },
  row: { flexDirection: "row", gap: 12 },
  rail: { width: 12, alignItems: "center" },
  line: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: t.border },
  lineFirst: { top: 28 }, // starts at the first dot's center
  lineLast: { bottom: undefined, height: 28 }, // ends at the last dot's center
  dot: { marginTop: 22, width: 12, height: 12, borderRadius: 6, backgroundColor: t.primary },
  card: { flex: 1, gap: 8, marginBottom: 12, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: 14, ...cardShadow(t) },
  label: { ...type.section, color: t.text },
  meta: { ...type.caption, fontVariant: ["tabular-nums"], color: t.textMuted },
  photoWrap: { height: 160, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border },
  photo: { width: "100%", height: "100%" },
  veil: { backgroundColor: t.photoDim },
  body: { ...type.body, color: t.text },
  empty: { ...type.body, color: t.textMuted, textAlign: "center", paddingVertical: 24 },
}));
