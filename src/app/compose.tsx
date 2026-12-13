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
import { canSave, parseISO, unsavedFiles } from "@/lib/compose";
import { deleteEntry, getEntry, saveEntry, type Category } from "@/lib/db";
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

// name is set for photos already stored (edit mode); pending ones carry the store promise (null result = failed).
type Photo = { key: string; uri: string; name?: string; pending?: Promise<string | null> };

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
  const entryId = useRef(id ?? Crypto.randomUUID());

  // Dismissed without Save/Delete (Cancel, Android back, iOS swipe): drop the files stored this session.
  useEffect(
    () => () => {
      unmountedRef.current = true;
      if (committedRef.current) return;
      Promise.all(session.current).then((n) => deletePhotoFiles(n.filter((x): x is string => !!x)));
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
        setReady(true);
      })
      .catch(() => !cancelled && setError("Couldn't load this entry."));
    return () => {
      cancelled = true;
    };
  }, [db, id]);

  if (!baby) return null;
  const iso = todayISO(date);
  const inRange = iso <= todayISO() && iso >= baby.birth_date;
  const valid = ready && !busy && canSave(note, photos.length, inRange);

  const sessionFiles = async () => (await Promise.all(session.current)).filter((n): n is string => !!n);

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

  async function onSave() {
    if (!valid || !begin()) return;
    setError(null);
    try {
      const resolved = await Promise.all(photos.map(async (p) => p.name ?? (await p.pending)));
      if (unmountedRef.current) return; // dismissed while photos were processing: cleanup already deleted them, so don't save
      const names = resolved.filter((n): n is string => !!n);
      const failed = resolved.length - names.length;
      if (failed) {
        setPhotos(photos.filter((_, i) => resolved[i]));
        if (!note.trim() && names.length === 0) {
          setError("That photo couldn't be added. Please try again.");
          end();
          return;
        }
      }
      let removed: string[];
      committedRef.current = true; // set before the write so an unmount mid-save can't delete referenced files
      try {
        removed = await saveEntry(
          db,
          { id: entryId.current, date: iso, category, note: note.trim() || null, milestone_tag: category === "milestone" ? tag : null, photos: names },
          names.map(() => Crypto.randomUUID()),
        );
      } catch {
        committedRef.current = false; // keep the photos so Save can be retried; unmount cleanup removes them if the user leaves
        if (unmountedRef.current) deletePhotoFiles(await sessionFiles()); // left mid-save: the unmount cleanup was skipped
        setError("Couldn't save. Please try again.");
        end();
        return;
      }
      deletePhotoFiles([...removed, ...unsavedFiles(await sessionFiles(), names)]);
      if (failed) Alert.alert("Saved", `${failed === 1 ? "One photo" : `${failed} photos`} couldn't be added.`);
      if (!unmountedRef.current) router.back();
    } catch {
      setError("Couldn't save. Please try again.");
      end();
    }
  }

  async function onCancel() {
    if (!begin()) return;
    deletePhotoFiles(await sessionFiles());
    router.back();
  }

  function onDelete() {
    if (busyRef.current) return;
    Alert.alert("Delete this entry?", "The note and its photos will be removed from this device.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (!begin()) return;
          try {
            committedRef.current = true;
            deletePhotoFiles([...(await deleteEntry(db, id!)), ...(await sessionFiles())]);
            if (!unmountedRef.current) router.back();
          } catch {
            committedRef.current = false;
            if (unmountedRef.current) deletePhotoFiles(await sessionFiles());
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
