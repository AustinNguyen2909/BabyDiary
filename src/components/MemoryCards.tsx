import { Image } from "expo-image";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { Button, Icon } from "@/components/ui";
import { fmtDate, t as tr } from "@/i18n/device";
import { MILESTONES } from "@/lib/compose";
import { CATEGORY_LABELS, memoryEntries, type MemoryEntry } from "@/lib/db";
import { monthBirthday, onThisDayDates, pickMemory } from "@/lib/memories";
import { photoUri } from "@/lib/photos";
import { cardShadow, catColor, makeStyles, radius, type, useTheme } from "@/theme";

/** "On this day" and month-birthday cards for one baby; refresh changes when Home regains focus or the app returns. */
export function MemoryCards({ babyId, name, birth, today, refresh }: { babyId: string; name: string; birth: string; today: string; refresh: string }) {
  const db = useSQLiteContext();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const reduce = useReducedMotion();
  const [memory, setMemory] = useState<{ entry: MemoryEntry; months: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const dates = onThisDayDates(today, birth);
    memoryEntries(db, babyId, dates.map((d) => d.date))
      .then((rows) => {
        const e = pickMemory(rows);
        if (!cancelled) setMemory(e ? { entry: e, months: dates.find((d) => d.date === e.date)!.months } : null);
      })
      .catch(() => !cancelled && setMemory(null)); // a failed read = no card
    return () => {
      cancelled = true;
    };
  }, [db, babyId, birth, today, refresh]);
  const n = monthBirthday(birth, today);
  const enter = FadeIn.duration(reduce ? 150 : 220);
  const m = memory?.entry;
  const ago = memory && (memory.months % 12 === 0 ? tr("home.otdYears", { count: memory.months / 12 }) : tr("home.otdMonths", { count: memory.months }));
  const ms = m && MILESTONES.find((x) => x.tag === m.milestone_tag);
  const text = m ? (m.note ?? (ms ? tr(ms.key) : m.milestone_tag) ?? tr(CATEGORY_LABELS[m.category])) : "";
  const date = m ? fmtDate(m.date, { year: "numeric", month: "long", day: "numeric" }) : "";
  return (
    <>
      {m && ago && (
        <Animated.View entering={enter} style={styles.card}>
          <Pressable
            testID="memory-card"
            onPress={() => router.push({ pathname: "/compose", params: { id: m.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${tr("home.otdTitle")}, ${ago}, ${date}, ${text}`}
          >
            {m.photo && (
              <View>
                <Image source={{ uri: photoUri(m.photo) }} style={styles.photo} accessibilityLabel={tr("home.memoryPhoto")} />
                <View style={[StyleSheet.absoluteFill, styles.dim]} />
              </View>
            )}
            <View style={styles.body}>
              <Text style={[styles.eyebrow, { color: t.secondary }]}>{tr("home.otdTitle")}</Text>
              <Text style={styles.title}>{ago}</Text>
              <View style={styles.meta}>
                <View style={[styles.dot, { backgroundColor: catColor(t, m.category) }]} />
                <Text style={styles.muted}>{date}</Text>
              </View>
              <Text style={styles.text} numberOfLines={3}>{text}</Text>
            </View>
          </Pressable>
        </Animated.View>
      )}
      {n && (
        <Animated.View entering={enter} style={[styles.card, styles.birthday]} testID="month-birthday">
          <View style={styles.row}>
            <View style={styles.well}>
              <Icon name="smile" size={20} color={t.secondary} />
            </View>
            <Text style={[styles.title, styles.grow]}>{n % 12 === 0 ? tr("home.monthDayYears", { name, count: n / 12 }) : tr("home.monthDayMonths", { name, count: n })}</Text>
          </View>
          <Button
            testID="month-birthday-photo"
            variant="soft"
            icon="camera"
            label={tr("home.monthDayPhoto")}
            accessibilityLabel={tr("home.monthDayPhoto")}
            onPress={() => router.push({ pathname: "/compose", params: { date: today } })}
          />
        </Animated.View>
      )}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: radius.lg, marginTop: 16, overflow: "hidden", ...cardShadow(t) },
  photo: { width: "100%", height: 160 },
  dim: { backgroundColor: t.photoDim },
  body: { padding: 16, gap: 4, minHeight: 48 },
  eyebrow: { ...type.eyebrow },
  title: { ...type.section, color: t.text },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  muted: { ...type.num, fontSize: 13, color: t.textMuted },
  text: { ...type.body, color: t.text },
  birthday: { padding: 16, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  well: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: t.secondarySoft, alignItems: "center", justifyContent: "center" },
  grow: { flex: 1 },
}));
