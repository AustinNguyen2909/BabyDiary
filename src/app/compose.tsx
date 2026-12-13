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
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { canSave, formatDuration, parseISO, unsavedFiles } from "@/lib/compose";
import { deleteEntry, getEntry, saveEntry, type Category, type RemovedFiles } from "@/lib/db";
import { audioUri, deleteAudioFiles, deleteUri, storeRecording } from "@/lib/audio";
import { deletePhotoFiles, pickPhotos, photoUri, storePhoto } from "@/lib/photos";
import { theme } from "@/theme";

const CATEGORIES: { value: Category; label: string }[] = [
  { value: "diary", label: "Diary" },
  { value: "milestone", label: "Milestone" },
  { value: "vaccine", label: "Vaccine" },
  { value: "health", label: "Growth / Health" },
];
const MILESTONES = ["First smile", "Rolled over", "Sat up", "First tooth", "Crawled", "First word", "First steps", "First solids"];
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
      .catch(() => !cancelled && setError("Couldn't load this entry."));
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
      setError("Couldn't open your photos. Please try again.");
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
      setError("Couldn't start recording. Please try again.");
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
      return setError("Couldn't save the recording. Please try again.");
    }
    setAudioModeAsync(IDLE_MODE).catch(() => {}); // back to speaker playback
    const file = prepared() || uri; // Android reports "" when unset
    if (!file) return setError("Couldn't save the recording. Please try again.");
    if (unmountedRef.current) return deleteUri(file);
    const pending = storeRecording(file).catch(() => null);
    audioSession.current.push(pending);
    const name = await pending;
    if (!name) {
      deleteUri(file);
      return setError("Couldn't save the recording. Please try again.");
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
          setError("That photo or voice note couldn't be added. Please try again.");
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
        setError("Couldn't save. Please try again.");
        end();
        return;
      }
      deletePhotoFiles([...removed.photos, ...unsavedFiles(await sessionFiles(), names)]);
      deleteAudioFiles([...removed.audio, ...unsavedFiles(await audioSessionFiles(), audioName ? [audioName] : [])]);
      if (failed || audioFailed) {
        const what = [failed && (failed === 1 ? "One photo" : `${failed} photos`), audioFailed && (failed ? "the voice note" : "The voice note")].filter(Boolean).join(" and ");
        Alert.alert("Saved", `${what} couldn't be added.`);
      }
      if (!unmountedRef.current) router.back();
    } catch {
      setError("Couldn't save. Please try again.");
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
    Alert.alert("Delete this entry?", "The note, photos and voice note will be removed from this device.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (!begin()) return;
          try {
            await finishRecording();
            committedRef.current = true;
            const gone = await deleteEntry(db, id!);
            deletePhotoFiles([...gone.photos, ...(await sessionFiles())]);
            deleteAudioFiles([...gone.audio, ...(await audioSessionFiles())]);
            if (!unmountedRef.current) router.back();
          } catch {
            committedRef.current = false;
            if (unmountedRef.current) {
              deletePhotoFiles(await sessionFiles());
              deleteAudioFiles(await audioSessionFiles());
            }
            setError("Couldn't delete. Please try again.");
            end();
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.content, { paddingTop: top + 20, paddingBottom: bottom + 20 }]} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{id ? "Edit entry" : "New entry"}</Text>
      <DateField label="Date" testID="compose-date" value={date} maximumDate={new Date()} onChange={setDate} />
      {!inRange && <Text style={styles.hint}>Choose a date between {baby.birth_date} and today.</Text>}
      <View style={styles.row}>
        {CATEGORIES.map((c) => (
          <Chip key={c.value} testID={`category-${c.value}`} label={c.label} selected={category === c.value} onPress={() => setCategory(c.value)} />
        ))}
      </View>
      {category === "milestone" && (
        <View style={styles.row}>
          {MILESTONES.map((m) => (
            <Chip key={m} testID={`milestone-${slug(m)}`} label={m} selected={tag === m} onPress={() => setTag(tag === m ? null : m)} />
          ))}
        </View>
      )}
      <TextInput
        testID="compose-note"
        accessibilityLabel="Note"
        style={[styles.input, { minHeight: 120, textAlignVertical: "top" }]}
        value={note}
        onChangeText={setNote}
        placeholder="What happened today?"
        placeholderTextColor={theme.muted}
        multiline
      />
      <View style={styles.row}>
        {photos.map((p, i) => (
          <View key={p.key} style={styles.thumbWrap}>
            <Image testID={`photo-thumb-${i}`} source={{ uri: p.uri }} style={styles.thumb} accessibilityLabel={`Photo ${i + 1}`} />
            <Pressable
              testID={`photo-remove-${i}`}
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${i + 1}`}
              hitSlop={8}
              disabled={busy}
              onPress={() => setPhotos((cur) => cur.filter((x) => x.key !== p.key))}
              style={styles.remove}
            >
              <Text style={styles.removeText}>×</Text>
            </Pressable>
          </View>
        ))}
      </View>
      {photos.length < MAX_PHOTOS && (
        <Pressable testID="compose-add-photos" accessibilityRole="button" accessibilityLabel="Add photos" disabled={busy || !ready} onPress={onAdd} style={styles.secondary}>
          <Text style={styles.body}>Add photos</Text>
        </Pressable>
      )}
      {recording ? (
        <View style={styles.row}>
          <Text testID="voice-timer" style={styles.body}>{formatDuration(recState.durationMillis)}</Text>
          <Pressable testID="voice-stop" accessibilityRole="button" accessibilityLabel="Stop recording" disabled={busy} onPress={onStop} style={[styles.secondary, styles.voiceBtn]}>
            <Text style={styles.body}>Stop</Text>
          </Pressable>
        </View>
      ) : voice ? (
        <View style={styles.row}>
          <Pressable testID="voice-play" accessibilityRole="button" accessibilityLabel={playing ? "Pause voice note" : "Play voice note"} disabled={busy || !voice.uri} onPress={onPlay} style={[styles.secondary, styles.voiceBtn]}>
            <Text style={styles.body}>{playing ? "Pause" : "Play"}</Text>
          </Pressable>
          <Text style={[styles.body, { alignSelf: "center" }]}>{formatDuration(voice.durationMs)}</Text>
          <Pressable testID="voice-delete" accessibilityRole="button" accessibilityLabel="Delete voice note" disabled={busy} onPress={() => { player.pause(); setVoice(null); }} style={[styles.secondary, styles.voiceBtn]}>
            <Text style={styles.body}>Delete voice note</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable testID="voice-record" accessibilityRole="button" accessibilityLabel="Record a voice note" disabled={busy || !ready} onPress={onRecord} style={styles.secondary}>
          <Text style={styles.body}>🎙 Record a voice note</Text>
        </Pressable>
      )}
      {denied && (
        <Text testID="voice-denied" style={styles.muted}>
          The microphone is off for BabyDiary. You can turn it on in Settings to record voice notes.
        </Text>
      )}
      {error && <Text style={styles.hint}>{error}</Text>}
      <Pressable
        testID="compose-save"
        accessibilityRole="button"
        accessibilityLabel="Save"
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={onSave}
        style={[styles.button, !valid && { opacity: 0.4 }]}
      >
        <Text style={styles.buttonText}>Save</Text>
      </Pressable>
      <Pressable testID="compose-cancel" accessibilityRole="button" accessibilityLabel="Cancel" disabled={busy} onPress={onCancel} style={styles.cancel}>
        <Text style={styles.body}>Cancel</Text>
      </Pressable>
      {id && (
        <Pressable testID="compose-delete" accessibilityRole="button" accessibilityLabel="Delete entry" disabled={busy || !ready} onPress={onDelete} style={styles.cancel}>
          <Text style={styles.body}>Delete entry</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function Chip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: theme.primary }]}
    >
      <Text style={styles.body}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: "700", color: theme.text },
  body: { fontSize: 16, color: theme.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 22, backgroundColor: theme.white },
  input: { fontSize: 16, color: theme.text, backgroundColor: theme.white, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12 },
  muted: { fontSize: 16, color: theme.muted },
  voiceBtn: { minWidth: 96, paddingHorizontal: 16 },
  hint: { fontSize: 16, color: "#B3483F" },
  thumbWrap: { width: 88, height: 88 },
  thumb: { width: 88, height: 88, borderRadius: 12 },
  remove: { position: "absolute", top: 2, right: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: theme.white, justifyContent: "center", alignItems: "center" },
  removeText: { fontSize: 20, color: theme.text, lineHeight: 22 },
  secondary: { minHeight: 48, borderRadius: 24, backgroundColor: theme.secondary, justifyContent: "center", alignItems: "center" },
  button: { minHeight: 48, borderRadius: 24, backgroundColor: theme.primary, justifyContent: "center", alignItems: "center" },
  cancel: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  buttonText: { fontSize: 18, fontWeight: "600", color: theme.text },
});
