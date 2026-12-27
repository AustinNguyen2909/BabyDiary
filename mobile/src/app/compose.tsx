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
import { useSQLiteContext, type SQLiteDatabase } from "expo-sqlite";
import kv from "expo-sqlite/kv-store";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, AppState, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/DateField";
import { Header } from "@/components/Header";
import { PhotoViewer } from "@/components/PhotoViewer";
import { BreathingDot, Button, Chip, FooterBar, Hint, Icon, Input, Label, Row, Switch } from "@/components/ui";
import { useKeepInputVisible } from "@/components/useKeepInputVisible";
import { fmtDate, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { earliestEntryDate } from "@/lib/calendar";
import { syncVaccineReminders } from "@/lib/reminders";
import { canSave, formatDuration, MILESTONES, parseISO, twinsFor, unsavedFiles } from "@/lib/compose";
import { CATEGORY_LABELS, countEntries, deleteEntry, getEntry, saveEntries, type Baby, type Category, type EntryItem, type OwnedEntry, type RemovedFiles } from "@/lib/db";
import { clearDraft, decideDraft, draftOwner, DRAFT_KEY, entryContent, parseDraft, writeDraft, type Content, type Draft, type Files } from "@/lib/draft";
import { dropFiles } from "@/lib/drop-files";
import { reportError, track as trackEvent } from "@/lib/monitoring";
import { audioExists, audioUri, copyRecording, deleteUri, storeRecording } from "@/lib/audio";
import { copyPhoto, pickPhotos, photoExists, photoUri, storePhoto } from "@/lib/photos";
import { rateAfter } from "@/lib/rating-device";
import { catColor, makeStyles, radius, type, useTheme, FONT } from "@/theme";

const CATEGORIES = Object.keys(CATEGORY_LABELS) as Category[];
const slug = (s: string) => s.toLowerCase().replace(/\s+/g, "-");
const MAX_PHOTOS = 5;
const MAX_VOICE_MS = 120_000;
const SAVE_DRAFT_MS = 500;
const IDLE_MODE = { allowsRecording: false, playsInSilentMode: true };
const DATE_LONG = { year: "numeric", month: "long", day: "numeric" } as const;

// name is set for photos already stored (edit mode, or once a new one is stored); pending ones carry the store promise (null result = failed).
type Photo = { key: string; uri: string; name?: string; pending?: Promise<string | null> };

// Always a stored file: it only appears once the recording has been moved into the document folder.
type Voice = { durationMs: number; name: string; uri: string };

// What the unmount, AppState and timer code reads: mirrored from state in an effect, never during render.
type Live = { iso: string; category: Category; tag: string | null; note: string; photos: Photo[]; voice: Voice | null };
type Ctx = {
  entryId: string;
  saved: Content | null; // the saved entry, null for a new one
  base: Files; // `added` of a restored draft: counts as this session's files
  stored: Files; // names stored this session that have resolved
  jobs: { photos: Promise<string | null>[]; audio: Promise<string | null>[] }; // every store started this session, including removed photos
  names: Record<string, string>; // photo key -> stored name, known the moment a store resolves (state only learns it after a render)
  live: Live;
  babyId: string; // the baby this composer works for
  closed: boolean; // Save, Delete or Discard went through: nothing may write the draft any more
  seq: number;
};

let mountSeq = 0; // bumped each time a wrapper reads the slot: tells a late unmount task that a newer composer owns it

// Work that outlives a composer (leave, or a Save/Delete still running after unmount). A new wrapper waits for it before reading the slot.
const inflight = new Set<Promise<unknown>>();
function track<T>(p: Promise<T>): Promise<T> {
  inflight.add(p);
  const done = () => void inflight.delete(p);
  p.then(done, done);
  return p;
}
/** Waits for the work in flight, but never more than 5 s: a hung photo store must not block the composer. */
const settled = () =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 5000);
    Promise.allSettled([...inflight]).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
/** The wrapper's read of the slot: it becomes the owner. A broken store means no draft. */
function takeSlot() {
  let draft: Draft | null = null;
  try {
    draft = parseDraft(kv.getItemSync(DRAFT_KEY));
  } catch {}
  return { draft, seq: ++mountSeq };
}

const isName = (n: string | null): n is string => !!n;
const uniq = (a: string[]) => [...new Set(a)];
const nameOf = (c: Ctx, p: Photo) => p.name ?? c.names[p.key];
const known = (c: Ctx) => c.live.photos.flatMap((p) => nameOf(c, p) ?? []);

const filesOf = (c: Ctx, more: Files = { photos: [], audio: [] }): Files => ({
  photos: uniq([...c.base.photos, ...c.stored.photos, ...more.photos]),
  audio: uniq([...c.base.audio, ...c.stored.audio, ...more.audio]),
});

/** `all` = every file of the session; with `onlyUsed`, `added` keeps just the ones the content references. */
function buildDraft(c: Ctx, photos: string[], all: Files, onlyUsed: boolean): Draft {
  const l = c.live;
  const voice = l.voice ? { name: l.voice.name, durationMs: l.voice.durationMs } : null;
  const added = onlyUsed ? { photos: all.photos.filter((n) => photos.includes(n)), audio: all.audio.filter((n) => n === voice?.name) } : all;
  return { v: 1, entryId: c.entryId, isNew: !c.saved, babyId: c.babyId, date: l.iso, category: l.category, tag: l.tag, note: l.note, photos, voice, added };
}

/** "failed" (a refused write or a kv error) is not "nothing to keep": the content's files must stay. */
const writeSlot = (c: Ctx, d: Draft): "written" | "removed" | "failed" => {
  try {
    const r = writeDraft(kv, d, c.saved);
    return r === "refused" ? "failed" : r;
  } catch {
    return "failed";
  }
};
const clearSlot = (c: Ctx) => {
  try {
    clearDraft(kv, c.entryId);
  } catch {}
};

/** Timer and AppState: write what is known now (photos still being stored join the next write). */
function saveNow(c: Ctx) {
  if (!c.closed) writeSlot(c, buildDraft(c, known(c), filesOf(c), false));
}

/**
 * Left without Save/Delete/Discard (back button, Android back, iOS swipe): keep the content as a draft and delete the session files it does not use.
 * Photos still being stored are added once they finish, unless a newer composer has taken over meanwhile.
 */
async function leave(db: SQLiteDatabase, c: Ctx) {
  if (c.seq !== mountSeq || c.closed) return; // a newer composer owns the slot and may use the same files: touch nothing
  const early = filesOf(c);
  const first = buildDraft(c, known(c), early, true);
  const kept = writeSlot(c, first) === "removed" ? null : first; // only really-nothing-to-keep frees the content's files
  await dropFiles(db, { photos: early.photos.filter((n) => !kept?.photos.includes(n)), audio: early.audio.filter((n) => n !== kept?.voice?.name) });
  const lateP = (await Promise.all(c.jobs.photos)).filter(isName).filter((n) => !early.photos.includes(n));
  const lateA = (await Promise.all(c.jobs.audio)).filter(isName).filter((n) => !early.audio.includes(n)); // a voice note is never in the draft if it finished after leaving
  if (!lateP.length && !lateA.length) return;
  if (c.seq !== mountSeq || c.closed) return dropFiles(db, { photos: lateP, audio: lateA }); // not the owner of the slot any more
  const photos = (await Promise.all(c.live.photos.map((p) => nameOf(c, p) ?? p.pending ?? null))).filter(isName);
  const all = filesOf(c, { photos: lateP, audio: lateA });
  const last = buildDraft(c, photos, all, true);
  const keep = writeSlot(c, last) === "removed" ? null : last;
  await dropFiles(db, { photos: all.photos.filter((n) => !keep?.photos.includes(n)), audio: all.audio.filter((n) => n !== keep?.voice?.name) });
}

type ViewState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "form"; n: number; seq: number; saved: OwnedEntry | null; draft: Draft | null }
  | { kind: "choice"; seq: number; draft: Draft; draftEntry: OwnedEntry | null; saved: OwnedEntry | null };

/** Photo and voice files named in a draft that no longer exist are dropped from it. */
const present = (d: Draft): Draft => ({ ...d, photos: d.photos.filter(photoExists), voice: d.voice && audioExists(d.voice.name) ? d.voice : null });

export default function Compose() {
  const db = useSQLiteContext();
  const { bottom } = useSafeAreaInsets();
  const { id, date: dateParam } = useLocalSearchParams<{ id?: string; date?: string }>();
  const styles = useStyles();
  // Nothing in flight: read the slot now, so a new entry without a draft renders at once. Otherwise wait first.
  const [first] = useState(() => (inflight.size ? null : takeSlot()));
  const [view, setView] = useState<ViewState>(() => (first && !id && !first.draft ? { kind: "form", n: 0, seq: first.seq, saved: null, draft: null } : { kind: "loading" }));
  const context = useBaby();
  const [{ baby: active, babies }] = useState(context); // frozen on open: a baby switched underneath must never get this entry
  const alive = useRef(true);
  const chose = useRef(false); // one choice only, also on a same-frame double tap
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (first && !id && !first.draft) return;
    let cancelled = false;
    (async () => {
      let owner = first;
      if (!owner) {
        await settled();
        if (cancelled) return;
        owner = takeSlot();
      }
      const { draft: slot, seq } = owner;
      const saved = id ? await getEntry(db, id) : null;
      const draftEntry = !slot ? null : slot.entryId === id ? saved : await getEntry(db, slot.entryId);
      const how = decideDraft(slot, id ?? null, draftEntry ? entryContent(draftEntry) : null, slot && draftOwner(slot, babies)?.id || null, active?.id ?? null);
      if (cancelled) return;
      if (how === "stale") {
        // The save went through but the app died before the slot was cleared: it is done. Best effort, never a load error.
        try {
          clearDraft(kv, slot!.entryId);
        } catch {}
        await dropFiles(db, slot!.added);
      }
      if (cancelled) return;
      if (how === "restore") return setView({ kind: "form", n: 1, seq, saved: draftEntry, draft: present(slot!) });
      if (how === "choice") return setView({ kind: "choice", seq, draft: slot!, draftEntry, saved });
      if (id && !saved) return router.back();
      setView({ kind: "form", n: 1, seq, saved, draft: null });
    })().catch(() => !cancelled && setView({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, [db, id, first, babies, active?.id]);

  /** A saved entry belongs to its own baby, a new one to its draft's baby, else to the active one. */
  const ownerOf = (saved: OwnedEntry | null, draft: Draft | null) => (saved && babies.find((b) => b.id === saved.baby_id)) || (draft && draftOwner(draft, babies)) || active;

  const shell = (children: ReactNode) => (
    <View style={styles.screen}>
      <Header backTestID="compose-back" title={tr(id ? "compose.edit" : "compose.new")} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + 20 }]}>{children}</ScrollView>
    </View>
  );
  if (view.kind === "loading") return shell(null);
  if (view.kind === "error")
    return shell(<Hint>{tr("compose.errLoad")}</Hint>);
  if (view.kind === "choice") {
    const { draft, draftEntry, saved, seq } = view;
    const choose = () => {
      if (chose.current) return false;
      return (chose.current = true);
    };
    const asked = (): ViewState => ({ kind: "form", n: 1, seq, saved, draft: null });
    return shell(
      <View testID="draft-choice" style={styles.choice}>
        <Text accessibilityRole="header" style={styles.title}>{tr("draft.choiceTitle")}</Text>
        {babies.length > 1 && <Text style={styles.muted}>{tr("compose.forBaby", { name: ownerOf(draftEntry, draft)?.name ?? "" })}</Text>}
        <Text style={styles.body}>{tr("draft.choiceBody", { date: fmtDate(draft.date, DATE_LONG) })}</Text>
        {draft.note.trim() !== "" && <Text numberOfLines={2} style={styles.muted}>{draft.note.trim()}</Text>}
        <Button testID="draft-continue" label={tr("draft.continue")} accessibilityLabel={tr("draft.continue")} onPress={() => choose() && setView({ kind: "form", n: 1, seq, saved: draftEntry, draft: present(draft) })} />
        <Button
          testID="draft-drop"
          variant="ghost"
          label={tr("draft.drop")}
          accessibilityLabel={tr("draft.drop")}
          onPress={async () => {
            if (!choose()) return;
            setView({ kind: "loading" });
            try {
              clearDraft(kv, draft.entryId);
              await dropFiles(db, draft.added);
            } catch {}
            if (!alive.current) return;
            if (id && !saved) return router.back();
            setView(asked());
          }}
        />
        <Button testID="draft-later" variant="quiet" label={tr("onb.notNow")} accessibilityLabel={tr("onb.notNow")} onPress={() => choose() && router.back()} />
      </View>,
    );
  }
  return <Composer key={view.n} baby={ownerOf(view.saved, view.draft)} babies={babies} seq={view.seq} saved={view.saved} draft={view.draft} dateParam={dateParam} onDiscarded={() => setView({ kind: "form", n: view.n + 1, seq: view.seq, saved: view.saved, draft: null })} />;
}

function Composer({ baby, babies, seq, saved, draft, dateParam, onDiscarded }: { baby: Baby | null; babies: Baby[]; seq: number; saved: OwnedEntry | null; draft: Draft | null; dateParam?: string; onDiscarded: () => void }) {
  const db = useSQLiteContext();
  const src = draft ?? (saved ? entryContent(saved) : null);
  const [date, setDate] = useState(() => parseISO(src?.date ?? dateParam) ?? new Date());
  const [category, setCategory] = useState<Category>(src?.category ?? "diary");
  const [tag, setTag] = useState<string | null>(src?.tag ?? null);
  const [note, setNote] = useState(src?.note ?? "");
  const [photos, setPhotos] = useState<Photo[]>(() => (src?.photos ?? []).map((name) => ({ key: name, uri: photoUri(name), name })));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false); // busy because of Save: only then does Save show a spinner
  const [viewing, setViewing] = useState<number | null>(null); // photo open in the viewer
  const scroll = useRef<ScrollViewInstance>(null);
  const keepInput = useKeepInputVisible(scroll);
  const [also, setAlso] = useState<Record<string, boolean>>({}); // not in the draft: a restored draft starts with every switch off
  const twinIds = useRef(new Map<string, string>()); // entry id per twin, stable across retries so a retry never saves twice
  // Sync guard shared by Save/Delete/Discard/Add: state alone lags a double tap.
  const busyRef = useRef(false);
  const committedRef = useRef(false);
  const unmountedRef = useRef(false);
  const [initVoice] = useState<Voice | null>(() => (src?.voice ? { durationMs: src.voice.durationMs, name: src.voice.name, uri: audioUri(src.voice.name) } : null));
  const [voice, setVoiceState] = useState<Voice | null>(initVoice);
  const voiceRef = useRef<Voice | null>(initVoice); // mirror: Save reads it right after stopping a recording
  const setVoice = (v: Voice | null) => {
    voiceRef.current = v;
    ctx.current.live.voice = v; // synchronously: leave() may run before the next render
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
  const iso = todayISO(date);
  const ctx = useRef<Ctx>({
    entryId: draft?.entryId ?? saved?.id ?? Crypto.randomUUID(),
    saved: saved ? entryContent(saved) : null,
    base: { photos: draft?.added.photos ?? [], audio: draft?.added.audio ?? [] },
    stored: { photos: [], audio: [] },
    jobs: { photos: [], audio: [] },
    names: {},
    live: { iso, category, tag, note, photos, voice },
    closed: false,
    babyId: baby?.id ?? "",
    seq, // from the wrapper that read the slot
  });
  const styles = useStyles();
  const { tokens: t } = useTheme();

  useEffect(() => {
    ctx.current.live = { iso, category, tag, note, photos, voice: voiceRef.current }; // the ref is ahead of a render already under way
  });

  // Draft: 500 ms after the last change...
  useEffect(() => {
    const timer = setTimeout(() => saveNow(ctx.current), SAVE_DRAFT_MS);
    return () => clearTimeout(timer);
  }, [iso, category, tag, note, photos, voice]);

  // ...and at once when the app leaves the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s !== "active" && saveNow(ctx.current));
    return () => sub.remove();
  }, []);

  // Left without Save/Delete/Discard (back button, Android back, iOS swipe, a tapped notification): keep a draft.
  useEffect(() => {
    const c = ctx.current; // the object is only mutated, never replaced
    const rec = recorderRef.current;
    return () => {
      unmountedRef.current = true;
      if (recordingRef.current) {
        // left mid-recording: stop and throw the file away
        recordingRef.current = false;
        const uri = rec.uri; // read now: the hook releases the recorder on unmount
        rec.stop().catch(() => {}).finally(() => uri && deleteUri(uri));
        setAudioModeAsync(IDLE_MODE).catch(() => {});
      }
      if (committedRef.current || c.closed) return;
      track(leave(db, c).catch(() => {}));
    };
  }, [db]);

  useEffect(() => {
    if (recording && recState.isRecording && recState.durationMillis >= MAX_VOICE_MS) onStop();
  });

  if (!baby) return null;
  const earliest = earliestEntryDate(baby.birth_date);
  const inRange = iso <= todayISO() && iso >= earliest;
  const valid = !busy && canSave(note, photos.length, !!voice || recording, inRange);

  const sessionFiles = async () => (await Promise.all(ctx.current.jobs.photos)).filter(isName);
  const audioSessionFiles = async () => (await Promise.all(ctx.current.jobs.audio)).filter(isName);
  /** Discard, Delete: the draft is gone, then every session file and the draft's `added` files that no row uses. */
  const closeAndDrop = async (extra: Files = { photos: [], audio: [] }) => {
    const c = ctx.current;
    c.closed = true;
    clearSlot(c);
    await dropFiles(db, { photos: [...extra.photos, ...c.base.photos, ...(await sessionFiles())], audio: [...extra.audio, ...c.base.audio, ...(await audioSessionFiles())] });
  };

  const begin = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  };
  const end = () => {
    busyRef.current = false;
    setBusy(false);
    setSaving(false);
  };

  async function onAdd() {
    if (!begin()) return; // also blocks a second picker from a double tap
    try {
      const free = MAX_PHOTOS - photos.length;
      const picked = (await pickPhotos(free)).slice(0, free);
      if (unmountedRef.current) return; // left while the picker was open: store nothing
      const added = picked.map((p): Photo => {
        const key = Crypto.randomUUID();
        const pending = storePhoto(p).catch((e) => {
          reportError("photo_save", e);
          return null;
        });
        ctx.current.jobs.photos.push(pending);
        pending.then((name) => {
          if (!name) return;
          ctx.current.stored.photos.push(name);
          ctx.current.names[key] = name; // known at once; state learns it after a render
          // the name goes into state so the next draft write includes it
          if (!unmountedRef.current) setPhotos((cur) => cur.map((x) => (x.key === key ? { ...x, name } : x)));
        });
        return { key, uri: p.uri, pending };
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
    if (recordingRef.current || voiceRef.current || !begin()) return; // begin(): everything else is blocked while preparing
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
    ctx.current.jobs.audio.push(pending);
    const name = await pending;
    if (!name) {
      deleteUri(file);
      return setError(tr("compose.errRecordSave"));
    }
    if (unmountedRef.current) return void (committedRef.current || dropFiles(db, { photos: [], audio: [name] })); // left during the store: the unmount cleanup missed this file
    ctx.current.stored.audio.push(name);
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

  const onSave = () => track(doSave());
  async function doSave() {
    if (!valid || !begin()) return;
    setSaving(true);
    setError(null);
    const c = ctx.current;
    const copies: Files = { photos: [], audio: [] }; // the twins' own files
    try {
      const wasRecording = recordingRef.current;
      await finishRecording();
      const v0 = voiceRef.current;
      const v = v0 && audioExists(v0.name) ? v0 : null; // a row must never point to a file that is already gone
      const audioName = v?.name ?? null;
      const resolved = (await Promise.all(photos.map(async (p) => p.name ?? (await p.pending)))).map((n) => (n && photoExists(n) ? n : null));
      if (unmountedRef.current) return; // dismissed while photos were processing: the unmount path kept them as a draft, so don't save
      const names = resolved.filter(isName);
      const failed = resolved.length - names.length;
      const audioFailed = (wasRecording && !v0) || (!!v0 && !v);
      if (failed || audioFailed) {
        if (failed) setPhotos(photos.filter((_, i) => resolved[i]));
        if (v0 && !v) setVoice(null);
        if (!note.trim() && names.length === 0 && !audioName) {
          setError(tr("compose.errMedia"));
          end();
          return;
        }
      }
      const own: EntryItem = {
        babyId: baby!.id,
        entry: { id: c.entryId, date: iso, category, note: note.trim() || null, milestone_tag: category === "milestone" ? tag : null, photos: names, audio: v && audioName ? { file_name: audioName, duration_ms: v.durationMs } : null },
        photoIds: names.map(() => Crypto.randomUUID()),
        audioId: Crypto.randomUUID(),
      };
      const items = [own];
      if (!saved)
        for (const b of twinsFor(babies, baby!.id, iso).filter((x) => also[x.id])) {
          const twin: Files = { photos: names.map(() => `${Crypto.randomUUID()}.jpg`), audio: audioName ? [`${Crypto.randomUUID()}.m4a`] : [] };
          copies.photos.push(...twin.photos); // listed before they exist, so a half-written one is cleaned up too
          copies.audio.push(...twin.audio);
          for (const [i, n] of names.entries()) await copyPhoto(n, twin.photos[i]);
          if (audioName) await copyRecording(audioName, twin.audio[0]);
          if (!twinIds.current.has(b.id)) twinIds.current.set(b.id, Crypto.randomUUID());
          items.push({
            babyId: b.id,
            entry: { ...own.entry, id: twinIds.current.get(b.id)!, photos: twin.photos, audio: own.entry.audio && { ...own.entry.audio, file_name: twin.audio[0] } },
            photoIds: names.map(() => Crypto.randomUUID()),
            audioId: Crypto.randomUUID(),
          });
        }
      if (unmountedRef.current) return; // left while copying: the unmount path kept a draft, so don't save
      let removed: RemovedFiles;
      committedRef.current = true; // set before the write so an unmount mid-save can't delete referenced files
      try {
        removed = await saveEntries(db, items);
      } catch (e) {
        reportError("entry_save", e);
        committedRef.current = false; // keep the photos so Save can be retried
        // left mid-save: the unmount path was skipped, so keep the content as a draft now
        if (unmountedRef.current) await leave(db, c).catch(() => {}); // awaited: a new composer waits for this
        setError(tr("common.saveFailed"));
        end();
        return;
      }
      if (!saved) trackEvent("entry_saved", { type: category, has_photo: names.length > 0, has_voice: !!audioName });
      c.closed = true; // committed: the draft is done. Order: commit, clear the slot, delete files.
      clearSlot(c);
      await dropFiles(db, {
        photos: [...removed.photos, ...unsavedFiles([...c.base.photos, ...(await sessionFiles())], names)],
        audio: [...removed.audio, ...unsavedFiles([...c.base.audio, ...(await audioSessionFiles())], audioName ? [audioName] : [])],
      });
      if (failed || audioFailed) {
        const msg = failed && audioFailed ? tr("compose.partialBoth", { count: failed }) : failed ? tr("compose.partialPhotos", { count: failed }) : tr("compose.partialVoice");
        Alert.alert(tr("compose.savedTitle"), msg);
      }
      if (!unmountedRef.current) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        router.back();
        if (!failed && !audioFailed) rateAfter({ kind: "entries", edit: !!saved, count: () => countEntries(db) });
      }
    } catch {
      setError(tr("common.saveFailed"));
      end();
    } finally {
      if (!c.closed) await dropFiles(db, copies); // not committed: whatever the reason, no copy stays behind
    }
  }

  /** Before anything async: no timer or AppState write, and no composer opened meanwhile, may bring the draft back. */
  const closeDraft = () => {
    ctx.current.closed = true;
    clearSlot(ctx.current);
  };

  const onDiscardDraft = () => track(doDiscard());
  async function doDiscard() {
    if (!begin()) return;
    closeDraft();
    await finishRecording();
    await closeAndDrop();
    if (!unmountedRef.current) onDiscarded(); // remounts the form in its undrafted state
  }

  function onDelete() {
    if (busyRef.current) return;
    Alert.alert(tr("compose.deleteTitle"), tr("compose.deleteBody"), [
      { text: tr("common.cancel"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: () => track(doDelete()),
      },
    ]);
  }

  async function doDelete() {
    if (!begin()) return;
    const c = ctx.current;
    try {
      await finishRecording();
      if (unmountedRef.current) return; // left meanwhile: the content was kept as a draft, nothing is deleted
      committedRef.current = true;
      const gone = await deleteEntry(db, saved!.id);
      syncVaccineReminders(db); // a deleted vaccine entry brings its dose's reminders back; swallows its own errors
      await closeAndDrop(gone);
      if (!unmountedRef.current) router.back();
    } catch {
      committedRef.current = false;
      if (unmountedRef.current) await leave(db, c).catch(() => {});
      setError(tr("compose.errDelete"));
      end();
    }
  }

  const voiceLimit = tr("compose.voiceLimit", { n: MAX_VOICE_MS / 60_000 });
  const photoCount = `(${tr("feedback.count", { n: photos.length, max: MAX_PHOTOS })})`;

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Header backTestID="compose-back" title={tr(saved ? "compose.edit" : "compose.new")} />
      <ScrollView ref={scroll} {...keepInput} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {babies.length > 1 && <Text style={styles.muted}>{tr("compose.forBaby", { name: baby.name })}</Text>}
        {draft && (
          <View style={styles.banner}>
            <Text testID="draft-restored" style={styles.bannerText}>{tr("draft.restored")}</Text>
            <Button testID="draft-discard" variant="ghost" label={tr("draft.discard")} accessibilityLabel={tr("draft.discard")} disabled={busy} onPress={onDiscardDraft} />
          </View>
        )}
        <Label>{tr("common.date")}</Label>
        <DateField label={tr("common.date")} testID="compose-date" value={date} maximumDate={new Date()} onChange={setDate} />
        {!inRange && <Hint>{tr("common.dateRange", { from: fmtDate(earliest, { year: "numeric", month: "long", day: "numeric" }) })}</Hint>}
        <View style={styles.row}>
          {CATEGORIES.map((c) => (
            <Chip key={c} testID={`category-${c}`} accessibilityLabel={tr(CATEGORY_LABELS[c])} label={tr(CATEGORY_LABELS[c])} dot={catColor(t, c)} selected={category === c} onPress={() => setCategory(c)} style={styles.category} />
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
        <View style={styles.grid}>
          {photos.map((p, i) => (
            <View key={p.key} style={styles.cell}>
              <View style={styles.thumbWrap}>
                <Pressable testID={`photo-thumb-${i}`} accessibilityRole="button" accessibilityLabel={tr("compose.photo", { n: i + 1 })} onPress={() => { Keyboard.dismiss(); setViewing(i); }} style={styles.thumb}>
                  <Image source={{ uri: p.uri }} style={styles.thumb} />
                </Pressable>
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
            </View>
          ))}
          {photos.length < MAX_PHOTOS && (
            <View style={styles.cell}>
              <Pressable testID="compose-add-photos" accessibilityRole="button" accessibilityLabel={`${tr("compose.addPhotos")} ${photoCount}`} disabled={busy} onPress={onAdd} style={[styles.addTile, busy && styles.disabled]}>
                <Icon name="camera" size={22} color={t.textMuted} />
                <Text style={styles.addText}>{tr("compose.addPhotos")}</Text>
                <Text style={styles.addText}>{photoCount}</Text>
              </Pressable>
            </View>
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
          <Pressable testID="voice-record" accessibilityRole="button" accessibilityLabel={`${tr("compose.record")}, ${voiceLimit}`} disabled={busy} onPress={onRecord} style={[styles.voice, busy && styles.disabled]}>
            <Icon name="mic" size={20} color={t.primary} />
            <View style={styles.voiceText}>
              <Text style={styles.voiceLabel}>{tr("compose.record")}</Text>
              <Text style={styles.muted}>{voiceLimit}</Text>
            </View>
            <Text style={[styles.muted, styles.voiceHint]}>{tr("compose.tapToStart")}</Text>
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
        {!saved &&
          babies.map((b, i) =>
            twinsFor([b], baby.id, iso).length ? (
              <Row key={b.id} label={tr("compose.alsoFor", { name: b.name })}>
                <Switch testID={`also-for-${i}`} accessibilityLabel={tr("compose.alsoFor", { name: b.name })} value={!!also[b.id]} disabled={busy} onValueChange={(on) => setAlso((cur) => ({ ...cur, [b.id]: on }))} />
              </Row>
            ) : null,
          )}
        {saved && <Button testID="compose-delete" variant="danger" icon="trash" label={tr("compose.deleteEntry")} accessibilityLabel={tr("compose.deleteEntry")} disabled={busy} onPress={onDelete} />}
      </ScrollView>
      <FooterBar>
        {error && <Hint>{error}</Hint>}
        <Button testID="compose-save" loading={saving} label={tr("common.save")} accessibilityLabel={tr("common.save")} accessibilityState={{ disabled: !valid }} disabled={!valid} onPress={onSave} />
      </FooterBar>
      <PhotoViewer uris={photos.map((p) => p.uri)} index={viewing} onClose={() => setViewing(null)} />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 12 },
  title: { ...type.title, color: t.text, marginBottom: 4 },
  muted: { ...type.caption, color: t.textMuted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  category: { flexBasis: "48%", flexGrow: 1 }, // two per row, equal halves
  grid: { flexDirection: "row", flexWrap: "wrap", margin: -4 }, // the cells' padding makes the 8 gap
  cell: { width: "33.33%", aspectRatio: 1, padding: 4 },
  thumbWrap: { flex: 1, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border },
  thumb: { width: "100%", height: "100%" },
  dim: { backgroundColor: t.photoDim },
  remove: { position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: radius.pill, backgroundColor: t.scrimStrong, justifyContent: "center", alignItems: "center" },
  addTile: { flex: 1, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: t.borderStrong, backgroundColor: t.surfaceAlt, alignItems: "center", justifyContent: "center", gap: 2, padding: 4 },
  addText: { fontFamily: FONT, fontSize: 12, fontWeight: "600", color: t.textMuted, textAlign: "center" },
  disabled: { opacity: 0.45 },
  voice: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.md, backgroundColor: t.surfaceAlt },
  voiceRecording: { backgroundColor: t.primarySoft, borderWidth: 1, borderColor: t.primary },
  voiceLabel: { ...type.bodyMedium, color: t.text, flexShrink: 1 },
  voiceEnd: { marginLeft: "auto" },
  voiceText: { flex: 1 },
  voiceHint: { flexShrink: 1, maxWidth: "35%", textAlign: "right" },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: t.danger },
  timer: { ...type.num, ...type.bodyMedium, color: t.text },
  play: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.secondarySoft },
  playText: { fontFamily: FONT, fontSize: 15, fontWeight: "600", color: t.onSecondarySoft },
  voiceDelete: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  deleteText: { fontFamily: FONT, fontSize: 14, fontWeight: "600", color: t.danger },
  denied: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: t.dangerSoft },
  deniedText: { flexShrink: 1, fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.text },
  banner: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, paddingVertical: 4, paddingRight: 4, borderRadius: radius.md, backgroundColor: t.surfaceAlt },
  bannerText: { ...type.bodyMedium, color: t.text, flexShrink: 1 },
  choice: { gap: 12 },
  body: { ...type.body, color: t.text },
}));
