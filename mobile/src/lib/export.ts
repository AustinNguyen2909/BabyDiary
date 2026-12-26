import { Zip, ZipDeflate } from "fflate";
import { todayISO } from "./age.ts";
import { LAST_EXPORT_KEY } from "./backup-reminder.ts";
import { monitoring, sizeBucket } from "./events.ts";

type Db = { getAllAsync<T>(sql: string, ...params: string[]): Promise<T[]> };
type Row = Record<string, unknown>;

export type ExportData = {
  format: "babydiary-export";
  version: 2;
  exportedAt: string;
  babies: Row[];
  entries: Row[];
  photos: Row[];
  audio: Row[];
  vaccineRecords: Row[];
  healthLog: Row[]; // absent in older v2 files
  food: Row[]; // absent in older v2 files
  growth: Row[]; // absent in older v2 files
};

export async function exportData(db: Db, now = new Date()): Promise<ExportData> {
  const all = (sql: string) => db.getAllAsync<Row>(sql);
  return {
    format: "babydiary-export",
    version: 2,
    exportedAt: now.toISOString(),
    babies: await all("SELECT * FROM baby ORDER BY rowid"),
    entries: await all("SELECT * FROM entry ORDER BY date, created_at"),
    photos: await all("SELECT * FROM photo ORDER BY entry_id, position"),
    audio: await all("SELECT * FROM audio ORDER BY entry_id"),
    vaccineRecords: await all("SELECT * FROM vaccine_record ORDER BY baby_id, done_date, schedule_item_id"),
    healthLog: await all("SELECT * FROM health_log ORDER BY baby_id, at, id"),
    food: await all("SELECT * FROM food ORDER BY baby_id, first_date, rowid"),
    growth: await all("SELECT * FROM growth ORDER BY baby_id, date, rowid"),
  };
}

export type ZipFile = { path: string; read: () => Promise<Uint8Array> };

/**
 * Streams the export zip through `write`, one media file at a time (memory is bounded by about one file).
 * A file whose read fails is listed in `missingFiles`; a failing `write` rejects the whole call.
 * data.json goes last because missing files are only known at the end.
 */
export async function writeZip(
  data: ExportData,
  files: ZipFile[],
  write: (chunk: Uint8Array) => Promise<void>,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const chunks: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else chunks.push(chunk);
  });
  // fflate calls back synchronously: drain in order and await every write before reading on.
  const flush = async () => {
    for (const c of chunks.splice(0)) await write(c);
    if (failure) throw failure;
  };
  // ZipDeflate level 0 (stored), not ZipPassThrough: Java's streaming unzip rejects its output.
  const addEntry = async (path: string, bytes: Uint8Array) => {
    const entry = new ZipDeflate(path, { level: 0 });
    zip.add(entry);
    entry.push(bytes, true);
    await flush();
  };

  const missing: string[] = [];
  let done = 0;
  if (files.length) onProgress?.(0, files.length);
  for (const f of files) {
    let bytes: Uint8Array | null = null;
    try {
      bytes = await f.read();
    } catch {
      missing.push(f.path);
    }
    if (bytes) await addEntry(f.path, bytes);
    onProgress?.(++done, files.length);
  }
  await addEntry("data.json", new TextEncoder().encode(JSON.stringify({ ...data, missingFiles: missing }, null, 2)));
  zip.end();
  await flush();
}

const KEEP_AWAKE_TAG = "babydiary-export";

export type ExportResult = "ok" | "unavailable" | "noSpace";

let running: Promise<ExportResult> | null = null;
let progress: ((done: number, total: number) => void) | undefined;

/** One export at a time: leaving Settings and tapping again joins the running one, since two would overwrite the same zip. */
export function exportAndShare(db: Db, onProgress?: (done: number, total: number) => void): Promise<ExportResult> {
  progress = onProgress; // the latest caller (the screen on show) gets the progress
  running ??= runExport(db, (done, total) => progress?.(done, total)).finally(() => {
    running = null;
    progress = undefined;
  });
  return running;
}

/** Resolves when no export is running (restore must not delete files under one). */
export const exportSettled = (): Promise<void> => (running ?? Promise.resolve()).then(() => {}, () => {});

/** Builds the zip, then opens the share sheet. The trace and export_done are about the zip only. */
async function runExport(db: Db, onProgress?: (done: number, total: number) => void): Promise<ExportResult> {
  const Sharing = await import("expo-sharing");
  const { t } = await import("../i18n/device.ts");
  if (!(await Sharing.isAvailableAsync())) return "unavailable";
  const m = await monitoring();
  const now = new Date();
  let zip: Awaited<ReturnType<typeof buildZip>>;
  try {
    zip = await m.traced("export_zip", () => buildZip(db, now, onProgress));
  } catch (e) {
    m.track("export_done", { ok: false });
    m.reportError("export", e);
    throw e;
  }
  if (zip === "noSpace") {
    m.track("export_done", { ok: false });
    return "noSpace";
  }
  m.track("export_done", { ok: true, size_bucket: sizeBucket(zip.size) });
  try {
    await Sharing.shareAsync(zip.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: t("settings.exportDialog") });
  } catch (e) {
    m.reportError("export", e);
    throw e;
  }
  try {
    // `now` was taken before the data was read, so an entry written during the export still counts as new.
    (await import("expo-sqlite/kv-store")).default.setItemSync(LAST_EXPORT_KEY, now.toISOString());
  } catch {} // a kv-store failure must not turn a finished export into an error
  return "ok";
}

/** Streams the zip into the cache folder and checks it is really on disk. */
async function buildZip(db: Db, now: Date, onProgress?: (done: number, total: number) => void): Promise<{ uri: string; size: number } | "noSpace"> {
  const { Directory, File, FileMode, Paths } = await import("expo-file-system");
  const KeepAwake = await import("expo-keep-awake");
  const { photosDir } = await import("./photos.ts");
  const { audioDir } = await import("./audio.ts");

  const data = await exportData(db, now);
  let need = 0; // bytes of media to pack
  const toFiles = (folder: "photos" | "audio", dir: InstanceType<typeof Directory>, rows: Row[]): ZipFile[] =>
    rows.map((r) => {
      const f = new File(dir, String(r.file_name));
      if (f.exists) need += f.size;
      return {
        path: `${folder}/${r.file_name}`,
        read: async () => {
          if (!f.exists) throw new Error("missing");
          return f.bytes();
        },
      };
    });
  const files = [...toFiles("photos", photosDir(), data.photos), ...toFiles("audio", audioDir(), data.audio)];

  try {
    for (const item of new Directory(Paths.cache).list()) {
      try {
        if (item instanceof File && /^colly-export-.*\.zip$/.test(item.name)) item.delete();
      } catch {}
    }
  } catch {}
  const out = new File(Paths.cache, `colly-export-${todayISO(now)}.zip`);
  // Only blocks when the media certainly cannot fit; the size check after writing covers the rest.
  const free = Paths.availableDiskSpace as number | null; // iOS can report null
  if (free !== null && need > free) return "noSpace";

  let awake = false;
  let written = 0;
  try {
    // Keep-awake is best effort and never fails the export.
    awake = await KeepAwake.activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(() => true, () => false);
    out.create({ overwrite: true });
    const handle = out.open(FileMode.WriteOnly);
    try {
      await writeZip(data, files, async (chunk) => {
        await handle.writeBytes(chunk);
        written += chunk.length;
      }, onProgress);
    } finally {
      try { handle.close(); } catch {}
    }
    // The OS can delete a cache file under storage pressure while writes to the unlinked file still succeed.
    const check = new File(Paths.cache, out.name);
    if (!check.exists || check.size !== written) {
      try { check.delete(); } catch {}
      return "noSpace";
    }
  } catch (e) {
    try { out.delete(); } catch {}
    throw e;
  } finally {
    if (awake) KeepAwake.deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
  }
  return { uri: out.uri, size: written };
}
