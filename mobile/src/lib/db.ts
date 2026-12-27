import type { SQLiteDatabase } from "expo-sqlite";
import type { TKey } from "../i18n/index.ts";
import { migrateDb } from "./schema.ts";

export const DB_NAME = "babydiary.db";

export async function initDb(db: SQLiteDatabase) {
  await migrateDb(db);
}

export type Baby = {
  id: string;
  name: string;
  birth_date: string; // YYYY-MM-DD
  due_date: string | null;
  country: string;
  show_leaps: boolean;
};

type TxDb = {
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
};

type BabyRow = Omit<Baby, "show_leaps"> & { show_leaps: number };

export async function getBabies(db: TxDb): Promise<Baby[]> {
  const rows = await db.getAllAsync<BabyRow>("SELECT id, name, birth_date, due_date, country, show_leaps FROM baby ORDER BY rowid");
  return rows.map((r) => ({ ...r, show_leaps: r.show_leaps === 1 }));
}

// Never INSERT OR REPLACE: the replace deletes the baby row first, which cascades to every entry.
export async function saveBaby(db: TxDb, b: Baby) {
  await db.runAsync(
    `INSERT INTO baby (id, name, birth_date, due_date, country, show_leaps) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, birth_date = excluded.birth_date,
       due_date = excluded.due_date, country = excluded.country, show_leaps = excluded.show_leaps`,
    b.id,
    b.name,
    b.birth_date,
    b.due_date,
    b.country,
    b.show_leaps ? 1 : 0,
  );
}

// Country and leap windows are one setting for every baby (Settings); only that column is written.
export const setAllCountry = (db: TxDb, country: string) => db.runAsync("UPDATE baby SET country = ?", country);
export const setAllShowLeaps = (db: TxDb, on: boolean) => db.runAsync("UPDATE baby SET show_leaps = ?", on ? 1 : 0);

export async function getDoneVaccineIds(db: TxDb, babyId: string): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ schedule_item_id: string }>("SELECT schedule_item_id FROM vaccine_record WHERE baby_id = ?", babyId);
  return new Set(rows.map((r) => r.schedule_item_id));
}

export async function logVaccinesDone(
  db: TxDb,
  babyId: string,
  items: { id: string; name: string }[],
  date: string,
  note: string | null,
  id: string,
) {
  if (items.length === 0) return; // never write an empty vaccine entry
  const entryNote = items.map((i) => i.name).join(", ") + (note ? `\n${note}` : "");
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT INTO entry (id, baby_id, date, category, note, created_at) VALUES (?, ?, ?, 'vaccine', ?, ?)",
      id, babyId, date, entryNote, new Date().toISOString(),
    );
    for (const i of items)
      await db.runAsync(
        "INSERT OR REPLACE INTO vaccine_record (baby_id, schedule_item_id, done_date, entry_id, note) VALUES (?, ?, ?, ?, ?)",
        babyId, i.id, date, id, note,
      );
  });
}

export type Category = "diary" | "milestone" | "vaccine" | "health";
// Translation keys, not text: db.ts stays importable under node --test. Use t(CATEGORY_LABELS[c]).
export const CATEGORY_LABELS = { diary: "cat.diary", milestone: "cat.milestone", vaccine: "cat.vaccine", health: "cat.health" } as const satisfies Record<Category, TKey>;
export type Entry = {
  id: string;
  date: string; // YYYY-MM-DD
  category: Category;
  note: string | null;
  milestone_tag: string | null;
  created_at: string;
  photos: string[]; // file names, display order
  audio: { file_name: string; duration_ms: number } | null;
};

/** Files no longer referenced; they live in different folders, so they are kept apart. Delete them after the DB write resolves. */
export type RemovedFiles = { photos: string[]; audio: string[] };

type EntryRow = Omit<Entry, "photos" | "audio">;

async function withMedia<R extends EntryRow>(db: TxDb, r: R | null): Promise<(R & Pick<Entry, "photos" | "audio">) | null> {
  if (!r) return null;
  const p = await db.getAllAsync<{ file_name: string }>(
    "SELECT file_name FROM photo WHERE entry_id = ? ORDER BY position",
    r.id,
  );
  const a = await db.getFirstAsync<{ file_name: string; duration_ms: number }>(
    "SELECT file_name, duration_ms FROM audio WHERE entry_id = ?",
    r.id,
  );
  return { ...r, photos: p.map((x) => x.file_name), audio: a };
}

/** An entry read by id, with the baby it belongs to. */
export type OwnedEntry = Entry & { baby_id: string };
export const getEntry = (db: TxDb, id: string): Promise<OwnedEntry | null> =>
  db.getFirstAsync<EntryRow & { baby_id: string }>("SELECT * FROM entry WHERE id = ?", id).then((r) => withMedia(db, r));

export const latestEntry = (db: TxDb, babyId: string) =>
  db
    .getFirstAsync<EntryRow>("SELECT * FROM entry WHERE baby_id = ? ORDER BY date DESC, created_at DESC LIMIT 1", babyId)
    .then((r) => withMedia(db, r));

export type MemoryEntry = { id: string; date: string; category: Category; note: string | null; milestone_tag: string | null; photo: string | null };

/** The baby's diary and milestone entries on these dates (a sick day or vaccine never comes back as a memory); photo = first photo's file name. */
export const memoryEntries = (db: TxDb, babyId: string, dates: string[]) =>
  dates.length
    ? db.getAllAsync<MemoryEntry>(
        `SELECT e.id, e.date, e.category, e.note, e.milestone_tag,
           (SELECT p.file_name FROM photo p WHERE p.entry_id = e.id ORDER BY p.position LIMIT 1) AS photo
         FROM entry e WHERE e.baby_id = ? AND e.category IN ('diary', 'milestone') AND e.date IN (${dates.map(() => "?").join(",")})
         ORDER BY e.date, e.created_at`,
        babyId, ...dates,
      )
    : Promise.resolve([]);

export type SearchEntry = MemoryEntry & { has_audio: number };

/** Every entry of the baby, newest first, for in-memory search; photo = first photo's file name. */
export const searchEntries = (db: TxDb, babyId: string) =>
  db.getAllAsync<SearchEntry>(
    `SELECT e.id, e.date, e.category, e.note, e.milestone_tag,
       p.file_name AS photo, a.entry_id IS NOT NULL AS has_audio
     FROM entry e
     LEFT JOIN (SELECT entry_id, file_name, ROW_NUMBER() OVER (PARTITION BY entry_id ORDER BY position) AS rn FROM photo) p ON p.entry_id = e.id AND p.rn = 1
     LEFT JOIN audio a ON a.entry_id = e.id
     WHERE e.baby_id = ? ORDER BY e.date DESC, e.created_at DESC`,
    babyId,
  );

export type EntryItem = { babyId: string; entry: Omit<Entry, "created_at">; photoIds: string[]; audioId?: string };

function check({ entry: e, photoIds, audioId }: EntryItem) {
  if (photoIds.length !== e.photos.length) throw new Error("photoIds must match photos");
  if (e.audio && !audioId) throw new Error("audioId required with audio");
}

/** The writes of one entry; the caller holds the transaction. */
async function writeEntry(db: TxDb, { babyId, entry: e, photoIds, audioId }: EntryItem): Promise<RemovedFiles> {
  const removed: RemovedFiles = { photos: [], audio: [] };
  const old = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM photo WHERE entry_id = ?", e.id);
  removed.photos = old.map((p) => p.file_name).filter((f) => !e.photos.includes(f));
  const oldAudio = await db.getFirstAsync<{ file_name: string }>("SELECT file_name FROM audio WHERE entry_id = ?", e.id);
  if (oldAudio && oldAudio.file_name !== e.audio?.file_name) removed.audio.push(oldAudio.file_name);
  await db.runAsync(
    `INSERT INTO entry (id, baby_id, date, category, note, milestone_tag, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET date = excluded.date, category = excluded.category,
       note = excluded.note, milestone_tag = excluded.milestone_tag`,
    e.id, babyId, e.date, e.category, e.note, e.milestone_tag, new Date().toISOString(),
  );
  await db.runAsync("UPDATE vaccine_record SET done_date = ? WHERE entry_id = ?", e.date, e.id); // keep a logged dose's date in step with its entry
  await db.runAsync("DELETE FROM photo WHERE entry_id = ?", e.id);
  for (let i = 0; i < e.photos.length; i++)
    await db.runAsync("INSERT INTO photo (id, entry_id, file_name, position) VALUES (?, ?, ?, ?)", photoIds[i], e.id, e.photos[i], i);
  await db.runAsync("DELETE FROM audio WHERE entry_id = ?", e.id);
  if (e.audio) await db.runAsync("INSERT INTO audio (id, entry_id, file_name, duration_ms) VALUES (?, ?, ?, ?)", audioId!, e.id, e.audio.file_name, e.audio.duration_ms);
  return removed;
}

/** Upserts the entry and replaces its photos and audio. photoIds: one row id per photo; audioId: row id for e.audio. Returns removed file names; delete those files after this resolves. */
export function saveEntry(
  db: TxDb,
  babyId: string,
  e: Omit<Entry, "created_at">,
  photoIds: string[],
  audioId?: string,
): Promise<RemovedFiles> {
  return saveEntries(db, [{ babyId, entry: e, photoIds, audioId }]);
}

/** Several entries in one transaction (all or nothing). Returns the removed files of all of them. */
export async function saveEntries(db: TxDb, items: EntryItem[]): Promise<RemovedFiles> {
  items.forEach(check);
  const removed: RemovedFiles = { photos: [], audio: [] };
  await db.withTransactionAsync(async () => {
    for (const item of items) {
      const r = await writeEntry(db, item);
      removed.photos.push(...r.photos);
      removed.audio.push(...r.audio);
    }
  });
  return removed;
}

/** Returns the photo and audio file names; delete the files only after this resolves. */
export async function deleteEntry(db: TxDb, id: string): Promise<RemovedFiles> {
  const files: RemovedFiles = { photos: [], audio: [] };
  await db.withTransactionAsync(async () => {
    const p = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM photo WHERE entry_id = ?", id);
    files.photos = p.map((x) => x.file_name);
    const a = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM audio WHERE entry_id = ?", id);
    files.audio = a.map((x) => x.file_name);
    await db.runAsync("DELETE FROM vaccine_record WHERE entry_id = ?", id); // deleting the entry is how a wrong Log Done is undone
    await db.runAsync("DELETE FROM entry WHERE id = ?", id);
  });
  return files;
}

export type DaySummary = { date: string; count: number; photo: string | null; hasAudio: boolean; categories: Category[] };

/** All entries of one day by created_at, with media, in three queries. */
export async function dayEntries(db: TxDb, babyId: string, date: string): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>("SELECT * FROM entry WHERE baby_id = ? AND date = ? ORDER BY created_at", babyId, date);
  const photos = await db.getAllAsync<{ entry_id: string; file_name: string }>(
    "SELECT p.entry_id, p.file_name FROM photo p JOIN entry e ON e.id = p.entry_id WHERE e.baby_id = ? AND e.date = ? ORDER BY p.position",
    babyId, date,
  );
  const audio = await db.getAllAsync<{ entry_id: string; file_name: string; duration_ms: number }>(
    "SELECT a.entry_id, a.file_name, a.duration_ms FROM audio a JOIN entry e ON e.id = a.entry_id WHERE e.baby_id = ? AND e.date = ?",
    babyId, date,
  );
  return rows.map((r) => {
    const a = audio.find((x) => x.entry_id === r.id);
    return {
      ...r,
      photos: photos.filter((p) => p.entry_id === r.id).map((p) => p.file_name),
      audio: a ? { file_name: a.file_name, duration_ms: a.duration_ms } : null,
    };
  });
}

export type CalendarFilter = Category | "photos";

/** One row per day with entries in [fromISO, toISO]; photo = first by entry created_at, then position. filter narrows the entries counted. */
export const monthSummary = (db: TxDb, babyId: string, fromISO: string, toISO: string, filter?: CalendarFilter) => {
  const cat = filter && filter !== "photos" ? filter : null;
  return db
    .getAllAsync<{ date: string; count: number; photo: string | null; has_audio: number; cats: string }>(
      `SELECT e.date AS date, COUNT(*) AS count,
         (SELECT p.file_name FROM photo p JOIN entry e2 ON e2.id = p.entry_id WHERE e2.baby_id = e.baby_id AND e2.date = e.date${cat ? " AND e2.category = ?" : ""}
          ORDER BY e2.created_at, p.position LIMIT 1) AS photo,
         MAX(EXISTS (SELECT 1 FROM audio a WHERE a.entry_id = e.id)) AS has_audio,
         GROUP_CONCAT(DISTINCT e.category) AS cats
       FROM entry e WHERE e.baby_id = ? AND e.date BETWEEN ? AND ?${
         filter === "photos" ? " AND EXISTS (SELECT 1 FROM photo p WHERE p.entry_id = e.id)" : filter ? " AND e.category = ?" : ""
       } GROUP BY e.date ORDER BY e.date`,
      ...(cat ? [cat] : []), babyId, fromISO, toISO, ...(cat ? [cat] : []),
    )
    .then((rows) => rows.map((r) => ({ date: r.date, count: r.count, photo: r.photo, hasAudio: !!r.has_audio, categories: (Object.keys(CATEGORY_LABELS) as Category[]).filter((c) => r.cats.split(",").includes(c)) })));
};

export const countEntries = (db: TxDb, babyId?: string) =>
  db.getFirstAsync<{ n: number }>(babyId ? "SELECT COUNT(*) AS n FROM entry WHERE baby_id = ?" : "SELECT COUNT(*) AS n FROM entry", ...(babyId ? [babyId] : [])).then((r) => r?.n ?? 0);

/** Removes the baby with all its entries, photos, voice notes and vaccine records (by cascade). Refuses the only baby. Delete the returned files only after this resolves. */
export async function deleteBaby(db: TxDb, id: string): Promise<RemovedFiles> {
  const files: RemovedFiles = { photos: [], audio: [] };
  await db.withTransactionAsync(async () => {
    const n = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM baby");
    if ((n?.n ?? 0) < 2) throw new Error("cannot delete the only baby");
    if (!(await db.getFirstAsync("SELECT 1 FROM baby WHERE id = ?", id))) throw new Error("unknown baby");
    const p = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM photo WHERE entry_id IN (SELECT id FROM entry WHERE baby_id = ?)", id);
    files.photos = p.map((x) => x.file_name);
    const a = await db.getAllAsync<{ file_name: string }>("SELECT file_name FROM audio WHERE entry_id IN (SELECT id FROM entry WHERE baby_id = ?)", id);
    files.audio = a.map((x) => x.file_name);
    await db.runAsync("DELETE FROM baby WHERE id = ?", id);
  });
  return files;
}
