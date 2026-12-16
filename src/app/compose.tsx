import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as Crypto from "expo-crypto";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { BreathingDot, Button, Chip, Hint, Icon, Input, Label } from "@/components/ui";
import { fmtDate, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { syncVaccineReminders } from "@/lib/reminders";
import { canSave, formatDuration, MILESTONES, parseISO, unsavedFiles } from "@/lib/compose";
import { CATEGORY_LABELS, deleteEntry, getEntry, saveEntry, type Category, type RemovedFiles } from "@/lib/db";
import { audioUri, deleteAudioFiles, deleteUri, storeRecording } from "@/lib/audio";
import { deletePhotoFiles, pickPhotos, photoUri, storePhoto } from "@/lib/photos";
import { catColor, makeStyles, radius, type, useTheme, FONT } from "@/theme";

const CATEGORIES = Object.keys(CATEGORY_LABELS) as Category[];
const slug = (s: string) => s.toLowerCase().replace(/\s+/g, "-");
const MAX_PHOTOS = 5;
const MAX_VOICE_MS = 120_000;
const IDLE_MODE = { allowsRecording: false, playsInSilentMode: true };

// name is set for photos already stored (edit mode); pending ones carry the store promise (null result = failed).
type Photo = { key: string; uri: string; name?: string; pending?: Promise<string | null> };

// Always a stored file: it only appears once the recording has been moved into the document folder.
type Voice = { durationMs: number; name: string; uri: string };

export default function Compose() {
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const { baby } = useBaby();
  const { id, date: dateParam } = useLocalSearchParams<{ id?: string; date?: string }>();
  const [date, setDate] = useState(() => (parseISO(dateParam) ?? new Date()));
  const [category, setCategory] = useState<Category>("diary");
  const [tag, setTag] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(!id);
  const [busy, setBusy] = useState(false);
  // Sync guard shared by Save/Cancel/Delete/Add: state alone lags a double tap.
  const busyRef = useRef(false);
  const committedRef = useRef(false);
  const unmountedRef = useRef(false);
  // Every storePhoto started this session, including photos removed later: all of them need cleanup.
  const session = useRef<Promise<string | null>[]>([]);
  const audioSession = useRef<Promise<string | null>[]>([]);
  const [voice, setVoiceState] = useState<Voice | null>(null);
  const voiceRef = useRef<Voice | null>(null); // mirror: Save reads it right after stopping a recording
  const setVoice = (v: Voice | null) => {
    voiceRef.current = v;
    setVoiceState(v);
  };
  const [recording, setRecording] = useState(false);
  const recordingRef = useRef(false);
  const [denied, setDenied] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderRef = useRef(recorder);
  const recState = useAudioRecorderState(recorder, 250);
  const player = useAudioPlayer(voice?.uri ?? null);
  const playing = useAudioPlayerStatus(player).playing;
  const entryId = useRef(id ?? Crypto.randomUUID());
  const styles = useStyles();
  const { tokens: t } = useTheme();

  // Dismissed without Save/Delete (Cancel, Android back, iOS swipe): drop the files stored this session.
  useEffect(
    () => () => {
      unmountedRef.current = true;
      if (recordingRef.current) {
        // left mid-recording: stop and throw the file away
        recordingRef.current = false;
        const rec = recorderRef.current;
        const uri = rec.uri; // read now: the hook releases the recorder on unmount
        rec.stop().catch(() => {}).finally(() => uri && deleteUri(uri));
        setAudioModeAsync(IDLE_MODE).catch(() => {});
      }
      if (committedRef.current) return;
      Promise.all(session.current).then((n) => deletePhotoFiles(n.filter((x): x is string => !!x)));
      Promise.all(audioSession.current).then((n) => deleteAudioFiles(n.filter((x): x is string => !!x)));
    },
    [],
  );

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getEntry(db, id)
      .then((e) => {
        if (cancelled) return;
        if (!e) return router.back();
        setDate(parseISO(e.date) ?? new Date());
        setCategory(e.category);
        setTag(e.milestone_tag);
        setNote(e.note ?? "");
        setPhotos(e.photos.map((name) => ({ key: name, uri: photoUri(name), name })));
        if (e.audio) setVoice({ durationMs: e.audio.duration_ms, name: e.audio.file_name, uri: audioUri(e.audio.file_name) });
        setReady(true);
      })
      .catch(() => !cancelled && setError(tr("compose.errLoad")));
    return () => {
      cancelled = true;
    };
  }, [db, id]);

  useEffect(() => {
    if (recording && recState.isRecording && recState.durationMillis >= MAX_VOICE_MS) onStop();
  });

  if (!baby) return null;
  const iso = todayISO(date);
  const inRange = iso <= todayISO() && iso >= baby.birth_date;
  const valid = ready && !busy && canSave(note, photos.length, !!voice || recording, inRange);

  const sessionFiles = async () => (await Promise.all(session.current)).filter((n): n is string => !!n);
  const audioSessionFiles = async () => (await Promise.all(audioSession.current)).filter((n): n is string => !!n);

  const begin = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  };
  const end = () => {
    busyRef.current = false;
    setBusy(false);
  };

  async function onAdd() {
    if (!ready || !begin()) return; // also blocks a second picker from a double tap
    try {
      const free = MAX_PHOTOS - photos.length;
      const picked = (await pickPhotos(free)).slice(0, free);
      const added = picked.map((p): Photo => {
        const pending = storePhoto(p).catch(() => null);
        session.current.push(pending);
        return { key: Crypto.randomUUID(), uri: p.uri, pending };
      });
      setPhotos((cur) => [...cur, ...added].slice(0, MAX_PHOTOS));
    } catch {
      setError(tr("compose.errPhotos"));
    } finally {
      end();
    }
  }

  const prepared = () => {
    try {
      return recorder.uri;
    } catch {
      return null;
    }
  };

  async function onRecord() {
    if (!ready || recordingRef.current || voiceRef.current || !begin()) return; // begin(): everything else is blocked while preparing
    let started = false;
    let didPrepare = false;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (unmountedRef.current) return;
      if (!perm.granted) return setDenied(true);
      setDenied(false);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (unmountedRef.current) return;
      await recorder.prepareToRecordAsync();
      didPrepare = true;
      if (unmountedRef.current) return;
      recorder.record();
      recordingRef.current = true;
      started = true;
      setRecording(true);
    } catch {
      setError(tr("compose.errRecordStart"));
    } finally {
      if (!started) {
        setAudioModeAsync(IDLE_MODE).catch(() => {});
        const uri = prepared();
        if (didPrepare) await recorder.stop().catch(() => {}); // Android keeps it prepared until stop; a retry would throw
        if (uri) deleteUri(uri);
      }
      end();
    }
  }

  /** Stops the recorder and stores the file; afterwards voiceRef is final (stored note, or null plus an inline error). The caller holds busy. No-op when not recording. */
  async function finishRecording() {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    setRecording(false);
    const ms = Math.min(recorder.getStatus().durationMillis, MAX_VOICE_MS);
    const uri = prepared();
    try {
      await recorder.stop();
    } catch {
      setAudioModeAsync(IDLE_MODE).catch(() => {});
      if (uri) deleteUri(uri);
      return setError(tr("compose.errRecordSave"));
    }
    setAudioModeAsync(IDLE_MODE).catch(() => {}); // back to speaker playback
    const file = prepared() || uri; // Android reports "" when unset
    if (!file) return setError(tr("compose.errRecordSave"));
    if (unmountedRef.current) return deleteUri(file);
    const pending = storeRecording(file).catch(() => null);
    audioSession.current.push(pending);
    const name = await pending;
    if (!name) {
      deleteUri(file);
      return setError(tr("compose.errRecordSave"));
    }
    if (unmountedRef.current) return void (committedRef.current || deleteAudioFiles([name])); // left during the store: the unmount cleanup missed this file
    setVoice({ durationMs: ms, name, uri: audioUri(name) });
  }

  async function onStop() {
    if (!recordingRef.current || !begin()) return;
    try {
      await finishRecording();
    } finally {
      end();
    }
  }

  async function onPlay() {
    if (playing) return player.pause();
    if (player.duration > 0 && player.currentTime >= player.duration - 0.05) await player.seekTo(0);
    player.play();
  }

  async function onSave() {
    if (!valid || !begin()) return;
    setError(null);
    try {
      const wasRecording = recordingRef.current;
      await finishRecording();
      const v = voiceRef.current;
      const audioName = v?.name ?? null;
      const resolved = await Promise.all(photos.map(async (p) => p.name ?? (await p.pending)));
      if (unmountedRef.current) return; // dismissed while photos were processing: cleanup already deleted them, so don't save
      const names = resolved.filter((n): n is string => !!n);
      const failed = resolved.length - names.length;
      const audioFailed = wasRecording && !v;
      if (failed || audioFailed) {
        if (failed) setPhotos(photos.filter((_, i) => resolved[i]));
        if (!note.trim() && names.length === 0 && !audioName) {
          setError(tr("compose.errMedia"));
          end();
          return;
        }
      }
      let removed: RemovedFiles;
      committedRef.current = true; // set before the write so an unmount mid-save can't delete referenced files
      try {
        removed = await saveEntry(
          db,
          { id: entryId.current, date: iso, category, note: note.trim() || null, milestone_tag: category === "milestone" ? tag : null, photos: names, audio: v && audioName ? { file_name: audioName, duration_ms: v.durationMs } : null },
          names.map(() => Crypto.randomUUID()),
          Crypto.randomUUID(),
        );
      } catch {
        committedRef.current = false; // keep the photos so Save can be retried; unmount cleanup removes them if the user leaves
        if (unmountedRef.current) {
          // left mid-save: the unmount cleanup was skipped
          deletePhotoFiles(await sessionFiles());
          deleteAudioFiles(await audioSessionFiles());
        }
        setError(tr("common.saveFailed"));
        end();
        return;
      }
      deletePhotoFiles([...removed.photos, ...unsavedFiles(await sessionFiles(), names)]);
      deleteAudioFiles([...removed.audio, ...unsavedFiles(await audioSessionFiles(), audioName ? [audioName] : [])]);
      if (failed || audioFailed) {
        const msg = failed && audioFailed ? tr("compose.partialBoth", { count: failed }) : failed ? tr("compose.partialPhotos", { count: failed }) : tr("compose.partialVoice");
        Alert.alert(tr("compose.savedTitle"), msg);
      }
      if (!unmountedRef.current) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        router.back();
      }
    } catch {
      setError(tr("common.saveFailed"));
      end();
    }
  }

  async function onCancel() {
    if (!begin()) return;
    await finishRecording(); // a recording in progress is stored, then removed with the rest of the session files
    deletePhotoFiles(await sessionFiles());
    deleteAudioFiles(await audioSessionFiles());
    if (!unmountedRef.current) router.back();
  }

  function onDelete() {
    if (busyRef.current) return;
    Alert.alert(tr("compose.deleteTitle"), tr("compose.deleteBody"), [
      { text: tr("common.cancel"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: async () => {
          if (!begin()) return;
          try {
            await finishRecording();
            committedRef.current = true;
            const gone = await deleteEntry(db, id!);
            syncVaccineReminders(db, baby!); // a deleted vaccine entry brings its dose's reminders back; swallows its own errors
            deletePhotoFiles([...gone.photos, ...(await sessionFiles())]);
            deleteAudioFiles([...gone.audio, ...(await audioSessionFiles())]);
            if (!unmountedRef.current) router.back();
          } catch {
            committedRef.current = false;
            if (unmountedRef.current) {
              deletePhotoFiles(await sessionFiles());
              deleteAudioFiles(await audioSessionFiles());
            }
            setError(tr("compose.errDelete"));
            end();
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 20, paddingBottom: bottom + 20 }]} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{tr(id ? "compose.edit" : "compose.new")}</Text>
      <Label>{tr("common.date")}</Label>
      <DateField label={tr("common.date")} testID="compose-date" value={date} maximumDate={new Date()} onChange={setDate} />
      {!inRange && <Hint>{tr("common.dateRange", { from: fmtDate(baby.birth_date, { year: "numeric", month: "long", day: "numeric" }) })}</Hint>}
      <View style={styles.row}>
        {CATEGORIES.map((c) => (
          <Chip key={c} testID={`category-${c}`} accessibilityLabel={tr(CATEGORY_LABELS[c])} label={tr(CATEGORY_LABELS[c])} dot={catColor(t, c)} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>
      {category === "milestone" && (
        <View style={styles.row}>
          {MILESTONES.map((m) => (
            <Chip key={m.tag} testID={`milestone-${slug(m.tag)}`} accessibilityLabel={tr(m.key)} label={tr(m.key)} selected={tag === m.tag} onPress={() => setTag(tag === m.tag ? null : m.tag)} />
          ))}
        </View>
      )}
      <Input testID="compose-note" accessibilityLabel={tr("common.note")} value={note} onChangeText={setNote} placeholder={tr("compose.notePlaceholder")} multiline />
      <View style={styles.row}>
        {photos.map((p, i) => (
          <View key={p.key} style={styles.thumbWrap}>
            <Image testID={`photo-thumb-${i}`} source={{ uri: p.uri }} style={styles.thumb} accessibilityLabel={tr("compose.photo", { n: i + 1 })} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim]} />
            <Pressable
              testID={`photo-remove-${i}`}
              accessibilityRole="button"
              accessibilityLabel={tr("compose.removePhoto", { n: i + 1 })}
              hitSlop={8}
              disabled={busy}
              onPress={() => setPhotos((cur) => cur.filter((x) => x.key !== p.key))}
              style={styles.remove}
            >
              <Icon name="close" size={14} color={t.onScrim} />
            </Pressable>
          </View>
        ))}
        {photos.length < MAX_PHOTOS && (
          <Pressable testID="compose-add-photos" accessibilityRole="button" accessibilityLabel={tr("compose.addPhotos")} disabled={busy || !ready} onPress={onAdd} style={[styles.addTile, (busy || !ready) && styles.disabled]}>
            <Icon name="camera" size={22} color={t.textMuted} />
            <Text style={styles.addText}>{tr("compose.addPhotos")}</Text>
          </Pressable>
        )}
      </View>
      {recording ? (
        <View style={[styles.voice, styles.voiceRecording]}>
          <BreathingDot style={styles.recDot} />
          <Text style={styles.voiceLabel}>{tr("compose.recording")}</Text>
          <Text testID="voice-timer" style={styles.timer}>{formatDuration(recState.durationMillis)}</Text>
          <Button testID="voice-stop" compact label={tr("compose.stop")} accessibilityLabel={tr("compose.stopRecording")} disabled={busy} onPress={onStop} style={styles.voiceEnd} />
        </View>
      ) : voice ? (
        <View style={styles.voice}>
          <Pressable testID="voice-play" accessibilityRole="button" accessibilityLabel={tr(playing ? "voice.pause" : "voice.play")} disabled={busy || !voice.uri} onPress={onPlay} style={styles.play}>
            <Icon name={playing ? "pause" : "play"} size={16} color={t.onSecondarySoft} />
            <Text style={styles.playText}>{tr(playing ? "common.pause" : "common.play")}</Text>
          </Pressable>
          <Text style={styles.timer}>{formatDuration(voice.durationMs)}</Text>
          <Pressable testID="voice-delete" accessibilityRole="button" accessibilityLabel={tr("voice.delete")} hitSlop={8} disabled={busy} onPress={() => { player.pause(); setVoice(null); }} style={[styles.voiceEnd, styles.voiceDelete]}>
            <Icon name="trash" size={16} color={t.danger} />
            <Text style={styles.deleteText}>{tr("common.delete")}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable testID="voice-record" accessibilityRole="button" accessibilityLabel={tr("compose.record")} disabled={busy || !ready} onPress={onRecord} style={[styles.voice, (busy || !ready) && styles.disabled]}>
          <Icon name="mic" size={20} color={t.primary} />
          <Text style={styles.voiceLabel}>{tr("compose.record")}</Text>
          <Text style={[styles.muted, styles.voiceEnd]}>{tr("compose.tapToStart")}</Text>
        </Pressable>
      )}
      {denied && (
        <View style={styles.denied}>
          <Icon name="micOff" size={18} color={t.danger} />
          <Text testID="voice-denied" style={styles.deniedText}>
            {tr("compose.micOff")}
          </Text>
        </View>
      )}
      {error && <Hint>{error}</Hint>}
      <Button testID="compose-save" label={tr("common.save")} accessibilityLabel={tr("common.save")} accessibilityState={{ disabled: !valid }} disabled={!valid} onPress={onSave} style={styles.save} />
      <Button testID="compose-cancel" variant="ghost" label={tr("common.cancel")} accessibilityLabel={tr("common.cancel")} disabled={busy} onPress={onCancel} />
      {id && <Button testID="compose-delete" variant="danger" icon="trash" label={tr("compose.deleteEntry")} accessibilityLabel={tr("compose.deleteEntry")} disabled={busy || !ready} onPress={onDelete} />}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 12 },
  title: { ...type.title, color: t.text, marginBottom: 4 },
  muted: { ...type.caption, color: t.textMuted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumbWrap: { width: 88, height: 88, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border },
  thumb: { width: "100%", height: "100%" },
  dim: { backgroundColor: t.photoDim },
  remove: { position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: radius.pill, backgroundColor: t.scrimStrong, justifyContent: "center", alignItems: "center" },
  addTile: { width: 88, height: 88, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: t.borderStrong, backgroundColor: t.surfaceAlt, alignItems: "center", justifyContent: "center", gap: 4 },
  addText: { fontFamily: FONT, fontSize: 12, fontWeight: "600", color: t.textMuted },
  disabled: { opacity: 0.45 },
  voice: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.md, backgroundColor: t.surfaceAlt },
  voiceRecording: { backgroundColor: t.primarySoft, borderWidth: 1, borderColor: t.primary },
  voiceLabel: { ...type.bodyMedium, color: t.text, flexShrink: 1 },
  voiceEnd: { marginLeft: "auto" },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: t.danger },
  timer: { ...type.num, ...type.bodyMedium, color: t.text },
  play: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.secondarySoft },
  playText: { fontFamily: FONT, fontSize: 15, fontWeight: "600", color: t.onSecondarySoft },
  voiceDelete: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  deleteText: { fontFamily: FONT, fontSize: 14, fontWeight: "600", color: t.danger },
  denied: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: t.dangerSoft },
  deniedText: { flexShrink: 1, fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.text },
  save: { marginTop: 8 },
}));
