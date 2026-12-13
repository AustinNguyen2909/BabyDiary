import { Image } from "expo-image";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ageOn, formatAge, todayISO } from "@/lib/age";
import { audioUri } from "@/lib/audio";
import { useBaby } from "@/lib/baby-context";
import { MONTH_NAMES } from "@/lib/calendar";
import { dayEntries, type Category, type Entry } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { theme } from "@/theme";

const LABELS: Record<Category, string> = { diary: "Diary", milestone: "Milestone", vaccine: "Vaccine", health: "Growth / Health" };

export default function DayDetail() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null); // file the player holds
  const player = useAudioPlayer(null);
  const playing = useAudioPlayerStatus(player).playing;
  const focused = useIsFocused();
  useEffect(() => {
    let cancelled = false;
    dayEntries(db, date)
      .then((rows) => !cancelled && setEntries(rows))
      .catch(() => {}); // an empty list beats an error prompt
    return () => {
      cancelled = true;
    };
  }, [db, date, focused]);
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
  const [y, m, d] = date.split("-").map(Number);
  const canAdd = date <= todayISO();
  const add = canAdd && (
    <Pressable testID="day-add" accessibilityRole="button" accessibilityLabel="Add to this day" onPress={() => router.push({ pathname: "/compose", params: { date } })} style={styles.button}>
      <Text style={styles.buttonText}>+ Add to this day</Text>
    </Pressable>
  );
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 20 }]}
      data={entries}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Pressable testID="day-back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={8} style={styles.back}>
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
          <Text testID="day-title" accessibilityRole="header" style={styles.title}>{`${MONTH_NAMES[m - 1]} ${d}, ${y}`}</Text>
          <Text testID="day-age" style={styles.muted}>
            {date >= baby.birth_date ? `${baby.name} was ${formatAge(ageOn(baby.birth_date, date))} old` : ""}
          </Text>
        </View>
      }
      ListEmptyComponent={<Text testID="day-empty" style={styles.muted}>Nothing saved for this day yet.</Text>}
      ListFooterComponent={<View style={styles.footer}>{add}</View>}
      renderItem={({ item: e }) => (
        <View style={styles.card}>
          <Pressable testID={`day-entry-${e.id}`} accessibilityRole="button" accessibilityLabel={`Edit ${LABELS[e.category]} entry${e.milestone_tag ? `, ${e.milestone_tag}` : ""}${e.note ? `, ${e.note}` : ""}`} onPress={() => router.push({ pathname: "/compose", params: { id: e.id } })} style={styles.content2}>
            <Text style={styles.label}>{LABELS[e.category]}{e.milestone_tag ? ` · ${e.milestone_tag}` : ""}</Text>
            {!!e.note && <Text style={styles.body}>{e.note}</Text>}
            {e.photos.length > 0 && (
              <View style={styles.photos}>
                {e.photos.map((f) => (
                  <Image key={f} source={{ uri: photoUri(f) }} style={styles.thumb} />
                ))}
              </View>
            )}
          </Pressable>
          {e.audio && (
            <Pressable testID={`day-play-${e.id}`} accessibilityRole="button" accessibilityLabel={playingId === e.id && playing ? "Pause voice note" : "Play voice note"} onPress={() => toggle(e)} style={styles.play}>
              <Text style={styles.body}>{`🎙 ${playingId === e.id && playing ? "Pause" : "Play"}`}</Text>
            </Pressable>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 20, gap: 12 },
  back: { minWidth: 44, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  backText: { fontSize: 18, color: theme.text },
  header: { gap: 4, marginBottom: 8 },
  title: { fontSize: 24, fontWeight: "700", color: theme.text },
  muted: { fontSize: 16, color: theme.muted },
  content2: { gap: 8 },
  card: { backgroundColor: theme.white, borderRadius: 16, padding: 14, gap: 8 },
  label: { fontSize: 14, fontWeight: "600", color: theme.muted },
  body: { fontSize: 16, color: theme.text },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 10 },
  play: { minHeight: 44, justifyContent: "center", borderRadius: 22, backgroundColor: theme.secondary, paddingHorizontal: 16, alignSelf: "flex-start" },
  footer: { marginTop: 8 },
  button: { minHeight: 48, borderRadius: 24, backgroundColor: theme.primary, justifyContent: "center", alignItems: "center" },
  buttonText: { fontSize: 18, fontWeight: "600", color: theme.text },
});
