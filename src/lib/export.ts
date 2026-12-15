import { zipSync } from "fflate";
import { todayISO } from "./age.ts";

type Db = { getAllAsync<T>(sql: string): Promise<T[]> };
type Row = Record<string, unknown>;

export type ExportData = {
  format: "babydiary-export";
  version: 1;
  exportedAt: string;
  baby: Row | null;
  entries: Row[];
  photos: Row[];
  audio: Row[];
  vaccineRecords: Row[];
};

export async function exportData(db: Db, now = new Date()): Promise<ExportData> {
  const all = (sql: string) => db.getAllAsync<Row>(sql);
  return {
    format: "babydiary-export",
    version: 1,
    exportedAt: now.toISOString(),
    baby: (await all("SELECT * FROM baby WHERE id = 1"))[0] ?? null,
    entries: await all("SELECT * FROM entry ORDER BY date, created_at"),
    photos: await all("SELECT * FROM photo ORDER BY entry_id, position"),
    audio: await all("SELECT * FROM audio ORDER BY entry_id"),
    vaccineRecords: await all("SELECT * FROM vaccine_record ORDER BY done_date, schedule_item_id"),
  };
}

export function buildZip(data: ExportData, files: { path: string; bytes: Uint8Array }[], missing: string[]): Uint8Array {
  const tree: Record<string, Uint8Array> = {
    "data.json": new TextEncoder().encode(JSON.stringify({ ...data, missingFiles: missing }, null, 2)),
  };
  for (const f of files) tree[f.path] = f.bytes;
  // shortcut: builds the whole zip in memory; move to a streaming/native zip if exports reach thousands of photos
  return zipSync(tree, { level: 0 });
}

/** Builds the zip in the cache folder and opens the share sheet. Returns false when sharing is unavailable. */
export async function exportAndShare(db: Db): Promise<boolean> {
  const { Directory, File, Paths } = await import("expo-file-system");
  const Sharing = await import("expo-sharing");
  const { t } = await import("../i18n/device.ts");
  const { photosDir } = await import("./photos.ts");
  const { audioDir } = await import("./audio.ts");
  if (!(await Sharing.isAvailableAsync())) return false;

  const now = new Date();
  const data = await exportData(db, now);
  const files: { path: string; bytes: Uint8Array }[] = [];
  const missing: string[] = [];
  const add = async (folder: "photos" | "audio", dir: InstanceType<typeof Directory>, rows: Row[]) => {
    for (const r of rows) {
      const path = `${folder}/${r.file_name}`;
      const f = new File(dir, String(r.file_name));
      try {
        if (!f.exists) throw new Error("missing");
        files.push({ path, bytes: await f.bytes() });
      } catch {
        missing.push(path);
      }
    }
  };
  await add("photos", photosDir(), data.photos);
  await add("audio", audioDir(), data.audio);
  const zip = buildZip(data, files, missing);

  try {
    for (const item of new Directory(Paths.cache).list()) {
      try {
        if (item instanceof File && /^babydiary-export-.*\.zip$/.test(item.name)) item.delete();
      } catch {}
    }
  } catch {}
  const out = new File(Paths.cache, `babydiary-export-${todayISO(now)}.zip`);
  out.create({ overwrite: true });
  await out.write(zip);
  await Sharing.shareAsync(out.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: t("settings.exportDialog") });
  return true;
}
