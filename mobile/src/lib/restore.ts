import { LAST_EXPORT_KEY, SNOOZED_KEY } from "./backup-reminder.ts";
import { daysBetween } from "./age.ts";
import { DRAFT_KEY } from "./draft.ts";
import { exportSettled } from "./export.ts";
import { monitoring } from "./events.ts";
import { CATEGORY_LABELS, type Baby } from "./db.ts";
import { HEALTH_KINDS, type HealthKind } from "./health.ts";
import { crc32, readEntry, readIndex, ZipError, type Reader, type ZipEntry } from "./zip-read.ts";

export type RestoreErrorCode = "notBackup" | "damaged" | "newer" | "noSpace";
export class RestoreError extends Error {
  code: RestoreErrorCode;
  constructor(code: RestoreErrorCode) {
    super(`restore: ${code}`);
    this.code = code;
  }
}

/** Highest export version this app reads. `parse` maps a v1 file (one baby, no ids) into the v2 shape. */
const SUPPORTED_VERSION = 2;

type Area = "photos" | "audio" | "tmp";
export type Store = {
  freeSpace(): number | null;
  /** Empties the folder, creating it when missing. */
  reset(area: Area): void;
  remove(area: Area): void;
  list(area: Area): string[];
  exists(area: Area, name: string): boolean;
  read(area: Area, name: string): Promise<Uint8Array | null>;
  write(area: Area, name: string, bytes: Uint8Array): Promise<void>;
  /** Creates the target folder when missing; never overwrites. */
  move(from: Area, to: Area, name: string, toName: string): Promise<void>;
  delete(area: Area, name: string): void;
};

type P = (string | number | null)[];
export type RestoreDb = {
  runAsync(sql: string, ...p: P): Promise<unknown>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
};

type Row = Record<string, unknown>;
type Parsed = {
  exportedAt: string | null;
  babies: { id: string | null; name: string; birth_date: string; due_date: string | null; country: string; show_leaps: number }[];
  entries: { id: string; baby_id: string | null; date: string; category: string; note: string | null; milestone_tag: string | null; created_at: string }[];
  photos: { id: string; entry_id: string; file_name: string; position: number }[];
  audio: { id: string; entry_id: string; file_name: string; duration_ms: number }[];
  vaccines: { baby_id: string | null; schedule_item_id: string; done_date: string; entry_id: string | null; note: string | null }[];
  healthLog: { id: string; baby_id: string | null; at: string; kind: HealthKind; temp_c: number | null; text: string | null; note: string | null }[];
  food: { id: string; baby_id: string | null; name: string; first_date: string; reaction: number; note: string | null }[];
  growth: { id: string; baby_id: string | null; date: string; weight_g: number | null; length_mm: number | null; head_mm: number | null; note: string | null }[];
};

export type Backup = {
  summary: { exportedAt: string | null; babyNames: string[]; entries: number; photos: number; audio: number; mediaBytes: number };
  reader: Reader;
  data: Parsed;
  media: Map<string, ZipEntry>; // "photos/<name>" and "audio/<name>", only the ones a row refers to
};

export type RestoreResult = {
  babies: Baby[];
  entries: number;
  photos: number;
  audio: number;
  vaccines: number;
  /** Rows dropped because their file is in neither the backup nor on the phone; the entry stays. */
  missing: { kind: "photo" | "audio"; date: string }[];
};

const bad = (): never => {
  throw new RestoreError("damaged");
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown) => (typeof v === "string" ? v : bad());
const nstr = (v: unknown) => (v === null ? null : str(v));
const date = (v: unknown) => {
  if (typeof v !== "string" || !DATE.test(v)) return bad();
  try { daysBetween(v, v); } catch { bad(); } // age.ts throws on impossible dates such as 2026-02-30
  return v;
};
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : bad());
const rows = (v: unknown) => (Array.isArray(v) ? (v as Row[]).map((r) => (r && typeof r === "object" ? r : bad())) : bad());
const unique = (seen: Set<string>, v: string) => (seen.has(v) ? bad() : void seen.add(v));
const PHOTO_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/; // no /i: a case-insensitive disk would match an existing lowercase file
const AUDIO_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$/;
const fileName = (v: unknown, re: RegExp) => (typeof v === "string" && re.test(v) ? v : bad()); // also blocks path traversal

/** data.json is untrusted: every field that reaches SQL or a path is checked here. */
function parse(j: Row): Parsed {
  if (j.format !== "babydiary-export") throw new RestoreError("notBackup");
  const v = j.version;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) bad();
  if ((v as number) > SUPPORTED_VERSION) throw new RestoreError("newer");
  const v1 = v === 1;
  const babyRow = (b: unknown, id: string | null) => {
    const r = b && typeof b === "object" ? (b as Row) : bad();
    return {
      id,
      name: str(r.name),
      birth_date: date(r.birth_date),
      due_date: r.due_date === null ? null : date(r.due_date),
      country: str(r.country),
      show_leaps: r.show_leaps === 0 || r.show_leaps === 1 ? (r.show_leaps as number) : bad(),
    };
  };
  const babyIds = new Set<string>();
  const babies = v1
    ? [babyRow(j.baby, null)] // any id in a v1 file is ignored
    : (Array.isArray(j.babies) && j.babies.length ? (j.babies as unknown[]) : bad()).map((b) => {
        const id = b && typeof b === "object" ? (b as Row).id : null;
        if (typeof id !== "string" || !id) bad();
        unique(babyIds, id as string);
        return babyRow(b, id as string);
      });
  const owner = (v: unknown) => (v1 ? null : babyIds.has(str(v)) ? (v as string) : bad()); // v1: any baby_id is ignored
  const ids = new Set<string>();
  const dates = new Map<string, string>();
  const entries = rows(j.entries).map((e) => {
    const id = str(e.id);
    unique(ids, id);
    if (!Object.hasOwn(CATEGORY_LABELS, str(e.category))) bad();
    return { id, baby_id: owner(e.baby_id), date: date(e.date), category: e.category as string, note: nstr(e.note), milestone_tag: nstr(e.milestone_tag), created_at: str(e.created_at) };
  });
  for (const e of entries) dates.set(e.id, e.date);
  const parent = (v: unknown) => (dates.has(str(v)) ? (v as string) : bad());
  const pids = new Set<string>();
  const photos = rows(j.photos).map((p) => {
    unique(pids, str(p.id));
    return { id: p.id as string, entry_id: parent(p.entry_id), file_name: fileName(p.file_name, PHOTO_NAME), position: int(p.position) };
  });
  const aids = new Set<string>();
  const aEntries = new Set<string>(); // audio.entry_id is UNIQUE
  const audio = rows(j.audio).map((a) => {
    unique(aids, str(a.id));
    unique(aEntries, parent(a.entry_id));
    return { id: a.id as string, entry_id: a.entry_id as string, file_name: fileName(a.file_name, AUDIO_NAME), duration_ms: int(a.duration_ms) };
  });
  const vids = new Set<string>();
  const vaccines = rows(j.vaccineRecords).map((r) => {
    const baby_id = owner(r.baby_id);
    unique(vids, `${baby_id}\n${str(r.schedule_item_id)}`);
    return { baby_id, schedule_item_id: r.schedule_item_id as string, done_date: date(r.done_date), entry_id: r.entry_id === null ? null : parent(r.entry_id), note: nstr(r.note) };
  });
  const hids = new Set<string>();
  const healthLog = (j.healthLog === undefined ? [] : rows(j.healthLog)).map((h) => { // files from before the health log have no key
    unique(hids, str(h.id));
    const at = str(h.at);
    if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(at)) bad();
    date(at.slice(0, 10));
    if (!HEALTH_KINDS.includes(h.kind as HealthKind)) bad();
    const temp_c = h.temp_c === null ? null : typeof h.temp_c === "number" && Number.isFinite(h.temp_c) ? h.temp_c : bad();
    return { id: h.id as string, baby_id: owner(h.baby_id), at, kind: h.kind as HealthKind, temp_c, text: nstr(h.text), note: nstr(h.note) };
  });
  const fids = new Set<string>();
  const food = (j.food === undefined ? [] : rows(j.food)).map((f) => { // files from before first foods have no key
    unique(fids, str(f.id));
    const name = str(f.name);
    if (!name.trim()) bad();
    const reaction = f.reaction === 0 || f.reaction === 1 ? (f.reaction as number) : bad();
    return { id: f.id as string, baby_id: owner(f.baby_id), name, first_date: date(f.first_date), reaction, note: nstr(f.note) };
  });
  const gids = new Set<string>();
  const posInt = (v: unknown) => (v === null ? null : Number.isInteger(v) && (v as number) > 0 ? (v as number) : bad());
  const growth = (j.growth === undefined ? [] : rows(j.growth)).map((r) => { // files from before the growth log have no key
    unique(gids, str(r.id));
    const weight_g = posInt(r.weight_g), length_mm = posInt(r.length_mm), head_mm = posInt(r.head_mm);
    if (weight_g === null && length_mm === null && head_mm === null) bad();
    return { id: r.id as string, baby_id: owner(r.baby_id), date: date(r.date), weight_g, length_mm, head_mm, note: nstr(r.note) };
  });
  return { exportedAt: typeof j.exportedAt === "string" ? j.exportedAt : null, babies, entries, photos, audio, vaccines, healthLog, food, growth };
}

/** Phase 1: reads and checks the backup. Changes nothing on the phone. */
export async function openBackup(reader: Reader): Promise<Backup> {
  try {
    const index = await readIndex(reader);
    const byName = new Map(index.map((e) => [e.name, e]));
    const dataEntry = byName.get("data.json");
    if (!dataEntry) throw new RestoreError("notBackup");
    let json: Row;
    try {
      json = JSON.parse(new TextDecoder().decode(await readEntry(reader, dataEntry)));
    } catch (e) {
      throw e instanceof ZipError ? e : new RestoreError("damaged");
    }
    if (!json || typeof json !== "object") throw new RestoreError("notBackup");
    const data = parse(json);
    const media = new Map<string, ZipEntry>();
    const want = [...data.photos.map((p) => `photos/${p.file_name}`), ...data.audio.map((a) => `audio/${a.file_name}`)];
    for (const path of want) {
      const e = byName.get(path);
      if (e) media.set(path, e);
    }
    return {
      summary: {
        exportedAt: data.exportedAt,
        babyNames: data.babies.map((b) => b.name),
        entries: data.entries.length,
        photos: data.photos.length,
        audio: data.audio.length,
        mediaBytes: [...media.values()].reduce((n, e) => n + e.size, 0),
      },
      reader,
      data,
      media,
    };
  } catch (e) {
    if (e instanceof ZipError) throw new RestoreError(e.kind === "notZip" ? "notBackup" : "damaged");
    throw e;
  }
}

let busy = false;

/** Phase 2: replaces everything. On any failure before the commit, only the files this run added are deleted. */
export async function restoreBackup(
  db: RestoreDb,
  store: Store,
  backup: Backup,
  onProgress?: (done: number, total: number) => void,
  uuid: () => string = () => globalThis.crypto.randomUUID(),
): Promise<RestoreResult> {
  if (busy) throw new Error("a restore is already running");
  busy = true;
  try {
    await exportSettled(); // deleting files under a running export would corrupt it
    return await run(db, store, backup, onProgress, uuid);
  } finally {
    busy = false;
  }
}

async function run(db: RestoreDb, store: Store, { reader, data, media, summary }: Backup, onProgress: ((d: number, t: number) => void) | undefined, uuid: () => string) {
  const free = store.freeSpace(); // null (unknown) continues
  if (free !== null && summary.mediaBytes > free) throw new RestoreError("noSpace");

  const areaOf = (path: string): Area => (path.startsWith("photos/") ? "photos" : "audio");
  const added: { area: Area; name: string }[] = [];
  try {
    // a) unpack into a fresh folder in the document directory (the OS may clear the cache under storage pressure)
    store.reset("tmp");
    const incoming = new Map<string, ZipEntry>(); // file name -> entry
    let done = 0;
    onProgress?.(0, media.size);
    for (const [path, entry] of media) {
      await store.write("tmp", path.slice(path.indexOf("/") + 1), await readEntry(reader, entry));
      incoming.set(path, entry);
      onProgress?.(++done, media.size);
    }

    // b) move into place; an existing file is never overwritten
    const renamed = new Map<string, string>(); // "photos/<old>" -> new name
    for (const [path, entry] of incoming) {
      const area = areaOf(path);
      const name = path.slice(path.indexOf("/") + 1);
      let target = name;
      const old = await store.read(area, name);
      if (old) {
        if (old.length === entry.size && crc32(old) === entry.crc) continue; // same file: keep it, not new
        target = uuid() + name.slice(name.lastIndexOf("."));
        renamed.set(path, target);
      }
      await store.move("tmp", area, name, target);
      added.push({ area, name: target });
    }

    // c) one transaction
    const missing: RestoreResult["missing"] = [];
    const dateOf = new Map(data.entries.map((e) => [e.id, e.date]));
    const resolve = (kind: "photo" | "audio", path: string, entryId: string, orig: string) => {
      const name = renamed.get(path) ?? orig;
      if (incoming.has(path) || store.exists(areaOf(path), orig)) return name;
      missing.push({ kind, date: dateOf.get(entryId)! });
      return null;
    };
    const photos = data.photos.flatMap((p) => {
      const n = resolve("photo", `photos/${p.file_name}`, p.entry_id, p.file_name);
      return n ? [{ ...p, file_name: n }] : [];
    });
    const audio = data.audio.flatMap((a) => {
      const n = resolve("audio", `audio/${a.file_name}`, a.entry_id, a.file_name);
      return n ? [{ ...a, file_name: n }] : [];
    });
    // v2 ids stay as in the file (per-baby settings and a later sync depend on them); a v1 baby has none and gets one new id
    const babies = data.babies.map((b) => ({ ...b, id: b.id ?? uuid() }));
    const v1Id = babies[0].id; // only used when the file is v1: every row then has a null baby_id
    await db.withTransactionAsync(async () => {
      for (const t of ["growth", "food", "health_log", "vaccine_record", "photo", "audio", "entry", "baby"]) await db.runAsync(`DELETE FROM ${t}`);
      for (const b of babies) {
        await db.runAsync("INSERT INTO baby (id, name, birth_date, due_date, country, show_leaps) VALUES (?, ?, ?, ?, ?, ?)", b.id, b.name, b.birth_date, b.due_date, b.country, b.show_leaps);
      }
      for (const e of data.entries) {
        await db.runAsync("INSERT INTO entry (id, baby_id, date, category, note, milestone_tag, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", e.id, e.baby_id ?? v1Id, e.date, e.category, e.note, e.milestone_tag, e.created_at);
      }
      for (const p of photos) await db.runAsync("INSERT INTO photo (id, entry_id, file_name, position) VALUES (?, ?, ?, ?)", p.id, p.entry_id, p.file_name, p.position);
      for (const a of audio) await db.runAsync("INSERT INTO audio (id, entry_id, file_name, duration_ms) VALUES (?, ?, ?, ?)", a.id, a.entry_id, a.file_name, a.duration_ms);
      for (const v of data.vaccines) {
        await db.runAsync("INSERT INTO vaccine_record (baby_id, schedule_item_id, done_date, entry_id, note) VALUES (?, ?, ?, ?, ?)", v.baby_id ?? v1Id, v.schedule_item_id, v.done_date, v.entry_id, v.note);
      }
      for (const h of data.healthLog) {
        await db.runAsync("INSERT INTO health_log (id, baby_id, at, kind, temp_c, text, note) VALUES (?, ?, ?, ?, ?, ?, ?)", h.id, h.baby_id ?? v1Id, h.at, h.kind, h.temp_c, h.text, h.note);
      }
      for (const f of data.food) {
        await db.runAsync("INSERT INTO food (id, baby_id, name, first_date, reaction, note) VALUES (?, ?, ?, ?, ?, ?)", f.id, f.baby_id ?? v1Id, f.name, f.first_date, f.reaction, f.note);
      }
      for (const r of data.growth) {
        await db.runAsync("INSERT INTO growth (id, baby_id, date, weight_g, length_mm, head_mm, note) VALUES (?, ?, ?, ?, ?, ?, ?)", r.id, r.baby_id ?? v1Id, r.date, r.weight_g, r.length_mm, r.head_mm, r.note);
      }
    });

    // d) committed: best effort, never fails the restore
    const used = { photos: new Set(photos.map((p) => p.file_name)), audio: new Set(audio.map((a) => a.file_name)) };
    for (const area of ["photos", "audio"] as const) {
      try {
        for (const name of store.list(area)) if (!used[area].has(name)) try { store.delete(area, name); } catch {}
      } catch {}
    }
    return { babies: babies.map((b) => ({ ...b, show_leaps: b.show_leaps === 1 })), entries: data.entries.length, photos: photos.length, audio: audio.length, vaccines: data.vaccines.length, missing };
  } catch (e) {
    for (const f of added) try { store.delete(f.area, f.name); } catch {}
    throw e instanceof ZipError ? new RestoreError("damaged") : e;
  } finally {
    try { store.remove("tmp"); } catch {}
  }
}

// ---- Expo binding ----

const KEEP_AWAKE_TAG = "babydiary-restore";

async function makeStore(): Promise<Store> {
  const { Directory, File, Paths } = await import("expo-file-system");
  const { photosDir } = await import("./photos.ts");
  const { audioDir } = await import("./audio.ts");
  const dir = (a: Area) => (a === "photos" ? photosDir() : a === "audio" ? audioDir() : new Directory(Paths.document, "restore-tmp"));
  const make = (a: Area) => dir(a).create({ idempotent: true, intermediates: true });
  return {
    freeSpace: () => Paths.availableDiskSpace as number | null, // iOS can report null
    reset(a) {
      const d = dir(a);
      if (d.exists) d.delete();
      make(a);
    },
    remove(a) {
      const d = dir(a);
      if (d.exists) d.delete();
    },
    list: (a) => (dir(a).exists ? dir(a).list().filter((i) => i instanceof File).map((i) => i.name) : []),
    exists: (a, n) => new File(dir(a), n).exists,
    async read(a, n) {
      const f = new File(dir(a), n);
      return f.exists ? f.bytes() : null;
    },
    async write(a, n, bytes) {
      const f = new File(dir(a), n);
      f.create({ overwrite: true });
      await f.write(bytes);
    },
    async move(from, to, n, toName) {
      make(to);
      await new File(dir(from), n).move(new File(dir(to), toName));
    },
    delete(a, n) {
      const f = new File(dir(a), n);
      if (f.exists) f.delete();
    },
  };
}

export type OpenedBackup = {
  summary: Backup["summary"];
  restore(db: RestoreDb, onProgress?: (done: number, total: number) => void): Promise<RestoreResult>;
  /** Always call: closes the file and, on iOS, deletes the temporary copy the picker made. */
  close(): Promise<void>;
};

/** Shows the system file picker. Null when cancelled. Throws RestoreError for a file that is not a usable backup. */
export async function pickAndOpenBackup(): Promise<OpenedBackup | null> {
  const { File, FileMode } = await import("expo-file-system");
  const picked = await File.pickFileAsync({ mimeTypes: ["application/zip", "application/x-zip-compressed", "application/octet-stream"] });
  if (picked.canceled) return null;
  const file = picked.result;
  // Android hands over the user's own content:// file: read-only, never deleted. iOS hands over a temporary copy.
  let handle: ReturnType<typeof file.open> | undefined;
  const close = async () => {
    try { handle?.close(); } catch {}
    if (process.env.EXPO_OS === "ios") try { file.delete(); } catch {}
  };
  const reader = (h: NonNullable<typeof handle>): Reader => ({
    size: h.size ?? 0,
    async read(offset, length) {
      const out = new Uint8Array(length);
      let got = 0;
      h.offset = offset;
      while (got < length) {
        const chunk = await h.readBytes(length - got);
        if (!chunk.length) break;
        out.set(chunk, got);
        got += chunk.length;
      }
      return out.subarray(0, got);
    },
  });
  try {
    handle = file.open(FileMode.ReadOnly);
    const backup = await openBackup(reader(handle));
    return {
      summary: backup.summary,
      async restore(db, onProgress) {
        const KeepAwake = await import("expo-keep-awake");
        const store = await makeStore();
        // Keep-awake is best effort and never fails the restore.
        const awake = await KeepAwake.activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(() => true, () => false);
        try {
          const { randomUUID } = await import("expo-crypto");
          const m = await monitoring();
          let result: RestoreResult;
          try {
            result = await m.traced("restore_zip", () => restoreBackup(db, store, backup, onProgress, randomUUID));
          } catch (e) {
            m.track("restore_done", { ok: false });
            m.reportError("restore", e);
            throw e;
          }
          m.track("restore_done", { ok: true });
          // Best effort, each on its own: one failing must not skip the others, and nothing fails a committed restore.
          const kv = await import("expo-sqlite/kv-store").then((m) => m.default, () => null);
          const attempt = (f: () => void) => {
            try { f(); } catch {}
          };
          if (kv) {
            attempt(() => kv.removeItemSync(DRAFT_KEY)); // the restore deleted every unreferenced file, so a draft would point at nothing
            attempt(() => {
              // The diary now equals the backup, so its export time is the last export (a future value is clamped to now).
              const at = Date.parse(backup.summary.exportedAt ?? "");
              if (Number.isNaN(at)) kv.removeItemSync(LAST_EXPORT_KEY);
              else kv.setItemSync(LAST_EXPORT_KEY, new Date(Math.min(at, Date.now())).toISOString());
            });
            attempt(() => kv.removeItemSync(SNOOZED_KEY));
          }
          return result;
        } finally {
          if (awake) KeepAwake.deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
        }
      },
      close,
    };
  } catch (e) {
    (await monitoring()).reportError("restore_open", e);
    await close();
    throw e;
  }
}
