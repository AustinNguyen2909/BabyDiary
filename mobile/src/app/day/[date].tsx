import { Image } from "expo-image";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Header } from "@/components/Header";
import { Button, Icon } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { ageOn, formatAge, todayISO } from "@/lib/age";
import { audioUri } from "@/lib/audio";
import { useBaby } from "@/lib/baby-context";
import { conceptionDate, vaccineDays } from "@/lib/calendar";
import { formatDuration, MILESTONES } from "@/lib/compose";
import { CATEGORY_LABELS as LABELS, dayEntries, getDoneVaccineIds, type Entry } from "@/lib/db";
import { countHealthDay } from "@/lib/health";
import { photoUri } from "@/lib/photos";
import { isShareable } from "@/lib/share-card";
import { scheduleFor } from "@/lib/vaccines";
import { cardShadow, catColor, makeStyles, radius, tint, type, useTheme, FONT } from "@/theme";

export default function DayDetail() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const { bottom } = useSafeAreaInsets();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [healthCount, setHealthCount] = useState(0);
  const [doneIds, setDoneIds] = useState<Set<string> | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null); // file the player holds
  const player = useAudioPlayer(null);
  const playing = useAudioPlayerStatus(player).playing;
  const focused = useIsFocused();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const babyId = baby?.id;
  useEffect(() => {
    if (!babyId) return;
    let cancelled = false;
    dayEntries(db, babyId, date)
      .then((rows) => !cancelled && setEntries(rows))
      .catch(() => {}); // an empty list beats an error prompt
    countHealthDay(db, babyId, date)
      .then((n) => !cancelled && setHealthCount(n))
      .catch(() => {});
    getDoneVaccineIds(db, babyId)
      .then((ids) => !cancelled && setDoneIds(ids))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [db, babyId, date, focused]);
  useEffect(() => {
    if (!focused) player.pause();
  }, [focused, player]);
  if (!baby) return null;
  const toggle = async (e: Entry) => {
    if (!e.audio) return;
    const file = e.audio.file_name;
    if (playingId === e.id && loaded === file) {
      if (playing) return player.pause();
    } else {
      setPlayingId(e.id);
      setLoaded(file);
      player.replace(audioUri(file));
    }
    if (player.duration > 0 && player.currentTime >= player.duration - 0.05) await player.seekTo(0);
    player.play();
  };
  const today = todayISO();
  const canAdd = date <= today;
  const schedule = scheduleFor(baby.country, lang);
  const due = (schedule && doneIds && vaccineDays(baby.birth_date, schedule.items, doneIds, today).get(date)) || [];
  const add = canAdd && (
    <Button testID="day-add" variant="soft" icon="plus" label={tr("day.add")} accessibilityLabel={tr("day.add")} onPress={() => router.push({ pathname: "/compose", params: { date } })} />
  );
  return (
    <View style={styles.screen}>
      <Header backTestID="day-back" titleTestID="day-title" title={fmtDate(date, { year: "numeric", month: "long", day: "numeric" })} />
      <FlatList
        style={styles.list}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + 20 }]}
        data={entries}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={
          <View style={styles.header}>
            {canAdd && ( // no "was 4 weeks old" for a day still to come
              <Text testID="day-age" style={styles.muted}>
                {date >= baby.birth_date
                  ? tr("age.wasOld", { name: baby.name, age: formatAge(ageOn(baby.birth_date, date), lang) })
                  : tr("day.beforeBirth", { name: baby.name, age: formatAge(ageOn(date, baby.birth_date), lang) })}
              </Text>
            )}
            {date === conceptionDate(baby.birth_date, baby.due_date) && (
              <View style={styles.markLine}>
                <Icon name="heart" size={18} color={t.textMuted} />
                <Text testID="day-conception" style={styles.muted}>{tr("cal.conception")}</Text>
              </View>
            )}
            {due.length > 0 && (
              <View testID="day-vaccines" style={styles.markLine}>
                <Icon name="syringe" size={18} color={t.catVaccine} />
                <View style={styles.markText}>
                  <Text style={styles.muted}>{tr("day.vaccinesDue")}</Text>
                  {due.map((i) => (
                    <Text key={i.id} style={styles.body}>{i.name}</Text>
                  ))}
                </View>
              </View>
            )}
            {healthCount > 0 && (
              <Pressable testID="day-health" accessibilityRole="button" onPress={() => router.dismissTo({ pathname: "/health", params: { date } })} style={styles.healthLine}>
                <Icon name="health" size={18} color={t.textMuted} />
                <Text style={styles.muted}>{tr("health.dayCount", { count: healthCount })}</Text>
              </Pressable>
            )}
          </View>
        }
        ListEmptyComponent={
          !canAdd ? undefined : // "nothing saved" is odd for a day still to come
          <View style={[styles.card, styles.empty]}>
            <View style={styles.moon}>
              <Icon name="moon" size={20} color={t.onSecondarySoft} />
            </View>
            <Text testID="day-empty" style={styles.emptyTitle}>{tr("day.empty")}</Text>
            <Text style={[styles.muted, styles.center]}>{tr("day.emptySub")}</Text>
            {add && <View style={styles.emptyAdd}>{add}</View>}
          </View>
        }
        ListFooterComponent={entries.length > 0 ? <View>{add}</View> : undefined}
        renderItem={({ item: e }) => {
          const color = catColor(t, e.category);
          const category = tr(LABELS[e.category]);
          const ms = MILESTONES.find((x) => x.tag === e.milestone_tag);
          const tag = ms ? tr(ms.key) : e.milestone_tag;
          const isPlaying = playingId === e.id && playing;
          return (
            <View style={styles.card}>
              <Pressable testID={`day-entry-${e.id}`} accessibilityRole="button" accessibilityLabel={`${tr("day.editEntry", { category })}${tag ? `, ${tag}` : ""}${e.note ? `, ${e.note}` : ""}`} onPress={() => router.push({ pathname: "/compose", params: { id: e.id } })} style={styles.entry}>
                <View style={[styles.badge, { backgroundColor: tint(color) }]}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text style={styles.badgeText}>{category}{tag ? ` · ${tag}` : ""}</Text>
                </View>
                {!!e.note && <Text style={styles.body}>{e.note}</Text>}
                {e.photos.length > 0 && (
                  <View style={styles.photos}>
                    {e.photos.map((f) => (
                      <View key={f} style={styles.thumbWrap}>
                        <Image source={{ uri: photoUri(f) }} style={styles.thumb} />
                        <View style={[StyleSheet.absoluteFill, styles.dim]} />
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>
              {isShareable(e.category) && (
                <Pressable testID={`share-${e.id}`} accessibilityRole="button" accessibilityLabel={tr("share.open")} onPress={() => router.push({ pathname: "/share-card", params: { id: e.id } })} hitSlop={4} style={styles.share}>
                  <Icon name="share" size={18} color={t.text} />
                </Pressable>
              )}
              {e.audio && (
                <View style={styles.player}>
                  <Pressable testID={`day-play-${e.id}`} accessibilityRole="button" accessibilityLabel={tr(isPlaying ? "voice.pause" : "voice.play")} onPress={() => toggle(e)} style={styles.play}>
                    <Icon name={isPlaying ? "pause" : "play"} size={16} color={t.onSecondarySoft} />
                    <Text style={styles.playText}>{tr(isPlaying ? "common.pause" : "common.play")}</Text>
                  </Pressable>
                  <Text style={styles.duration}>{formatDuration(e.audio.duration_ms)}</Text>
                </View>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  list: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 16, paddingTop: 8 },
  header: { gap: 4, marginBottom: 4 },
  muted: { ...type.body, color: t.textMuted },
  healthLine: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 },
  markLine: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 4 },
  markText: { flex: 1 },
  center: { textAlign: "center" },
  card: { backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: 16, gap: 14, ...cardShadow(t) },
  entry: { gap: 14 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  badgeText: { fontFamily: FONT, fontSize: 13, fontWeight: "600", color: t.text },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { ...type.body, color: t.text },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumbWrap: { width: 96, height: 96, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border },
  thumb: { width: "100%", height: "100%" },
  dim: { backgroundColor: t.photoDim },
  share: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, alignItems: "center", justifyContent: "center", alignSelf: "flex-end" },
  player: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 4, paddingRight: 16, borderRadius: radius.pill, backgroundColor: t.surfaceAlt },
  play: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.secondarySoft },
  playText: { fontFamily: FONT, fontSize: 15, fontWeight: "600", color: t.onSecondarySoft },
  duration: { ...type.num, ...type.caption, color: t.textMuted },
  empty: { alignItems: "center", padding: 20, gap: 8 },
  moon: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.secondarySoft, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { ...type.bodyMedium, color: t.text, textAlign: "center" },
  emptyAdd: { alignSelf: "stretch", marginTop: 8 },
}));
