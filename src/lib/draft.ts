// Composer draft: one slot in kv-store. Pure logic only (no native imports), so it runs under node --test.
import { parseISO } from "./compose.ts";
import type { Baby, Category, Entry } from "./db.ts";

export const DRAFT_KEY = "draft:compose";
const CATEGORIES: string[] = ["diary", "milestone", "vaccine", "health"] satisfies Category[];
const MAX_PHOTOS = 5;
// Our own file names only: a draft is untrusted input for the delete code.
const PHOTO_NAME = /^[\w-]+\.jpg$/;
const AUDIO_NAME = /^[\w-]+\.m4a$/;

export type Files = { photos: string[]; audio: string[] };
export type Content = {
  date: string; // YYYY-MM-DD
  category: Category;
  tag: string | null;
  note: string;
  photos: string[]; // file names, display order
  voice: { name: string; durationMs: number } | null;
};
export type Draft = Content & {
  v: 1;
  entryId: string;
  isNew: boolean;
  /** The baby it was written for; null in drafts written before babies were tracked (see draftOwner). */
  babyId: string | null;
  /** Files stored while the draft was being written; never the files an edited entry already had. */
  added: Files;
};

type Store = { getItemSync(k: string): string | null; setItemSync(k: string, v: string): void; removeItemSync(k: string): void };
type Q = { getAllAsync<T>(sql: string, ...p: string[]): Promise<T[]> };

const names = (v: unknown, re: RegExp, max = Infinity): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && re.test(x)).slice(0, max) : [];

/** Bad JSON or a wrong shape gives null, never a throw. Junk inside the lists is dropped. */
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  let j: any;
  try {
    j = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!j || typeof j !== "object" || j.v !== 1) return null;
  if (typeof j.entryId !== "string" || !j.entryId || typeof j.isNew !== "boolean") return null;
  if (typeof j.date !== "string" || !parseISO(j.date) || !CATEGORIES.includes(j.category)) return null;
  if (typeof j.note !== "string" || !Array.isArray(j.photos)) return null;
  const v = j.voice;
  const voice = v && typeof v === "object" && typeof v.name === "string" && AUDIO_NAME.test(v.name) && Number.isFinite(v.durationMs) && v.durationMs >= 0 ? { name: v.name, durationMs: v.durationMs } : null;
  return {
    v: 1,
    entryId: j.entryId,
    isNew: j.isNew,
    babyId: typeof j.babyId === "string" ? j.babyId : null,
    date: j.date,
    category: j.category,
    tag: typeof j.tag === "string" ? j.tag : null,
    note: j.note,
    photos: names(j.photos, PHOTO_NAME, MAX_PHOTOS),
    voice,
    added: { photos: names(j.added?.photos, PHOTO_NAME), audio: names(j.added?.audio, AUDIO_NAME) },
  };
}

/** The baby a draft belongs to: the one it names, else the first baby. */
export const draftOwner = (d: Draft, babies: Baby[]): Baby | null => babies.find((b) => b.id === d.babyId) ?? babies[0] ?? null;

export const entryContent = (e: Entry): Content => ({
  date: e.date,
  category: e.category,
  tag: e.milestone_tag,
  note: e.note ?? "",
  photos: e.photos,
  voice: e.audio ? { name: e.audio.file_name, durationMs: e.audio.duration_ms } : null,
});

const tagOf = (c: Content) => (c.category === "milestone" ? c.tag : null); // a tag only counts under Milestone, like in saveEntry

/** New entry: text, a photo or a voice note (a changed date or category alone is not enough). Edit: any difference from the saved entry. */
export function worthKeeping(c: Content, saved: Content | null): boolean {
  if (!saved) return c.note.trim() !== "" || c.photos.length > 0 || !!c.voice;
  return (
    c.date !== saved.date ||
    c.category !== saved.category ||
    tagOf(c) !== tagOf(saved) ||
    c.note.trim() !== saved.note.trim() ||
    c.photos.length !== saved.photos.length ||
    c.photos.some((p, i) => p !== saved.photos[i]) ||
    c.voice?.name !== saved.voice?.name
  );
}

export type WriteResult = "written" | "removed" | "refused";
/**
 * written: now in the slot. removed: nothing worth keeping, this entry's slot is cleared.
 * refused: the slot holds a valid draft of another entry, which is never overwritten.
 */
export function writeDraft(store: Store, d: Draft, saved: Content | null): WriteResult {
  if (!worthKeeping(d, saved)) {
    clearDraft(store, d.entryId);
    return "removed";
  }
  const cur = parseDraft(store.getItemSync(DRAFT_KEY));
  if (cur && cur.entryId !== d.entryId) return "refused";
  store.setItemSync(DRAFT_KEY, JSON.stringify(d));
  return "written";
}

/** Removes the slot only when it belongs to this entry id. */
export function clearDraft(store: Store, entryId: string) {
  if (parseDraft(store.getItemSync(DRAFT_KEY))?.entryId === entryId) store.removeItemSync(DRAFT_KEY);
}

export type DraftChoice = "none" | "stale" | "restore" | "choice";
/**
 * none: no draft. stale: a new-entry draft whose entry is already saved (the app died after the save), so drop it.
 * restore: the draft is for what was asked for. choice: it is for something else, so ask.
 * An edit draft whose entry is gone counts as a new-entry draft. An edit draft that no longer differs from its saved entry
 * is stale too (the app died after the edit's save, before the slot was cleared).
 * draftEntry: the saved content of the draft's entry, null when it does not exist.
 * owner / active: ids of the draft's baby and the active baby; a new entry never silently restores another baby's draft.
 */
export function decideDraft(draft: Draft | null, id: string | null, draftEntry: Content | null, owner: string | null = null, active: string | null = null): DraftChoice {
  if (!draft) return "none";
  const draftEntryExists = !!draftEntry;
  if (draft.isNew && draftEntryExists) return "stale";
  if (!draft.isNew && draftEntry && !worthKeeping(draft, draftEntry)) return "stale";
  const same = id ? draft.entryId === id : (draft.isNew || !draftEntryExists) && owner === active;
  return same ? "restore" : "choice";
}

/** The names that no photo or audio row refers to. If the query fails nothing is returned: never delete on doubt. */
export async function unreferenced(db: Q, f: Files): Promise<Files> {
  const pick = async (table: "photo" | "audio", list: string[]) => {
    const uniq = [...new Set(list)];
    if (!uniq.length) return [];
    const rows = await db.getAllAsync<{ file_name: string }>(`SELECT file_name FROM ${table} WHERE file_name IN (SELECT value FROM json_each(?))`, JSON.stringify(uniq));
    const used = new Set(rows.map((r) => r.file_name));
    return uniq.filter((n) => !used.has(n));
  };
  try {
    return { photos: await pick("photo", f.photos), audio: await pick("audio", f.audio) };
  } catch {
    return { photos: [], audio: [] };
  }
}
