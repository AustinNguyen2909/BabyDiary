import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { zipSync } from "fflate";
import { exportData, writeZip } from "./export.ts";
import { migrateDb } from "./schema.ts";
import { openBackup, restoreBackup, RestoreError, type RestoreDb, type Store } from "./restore.ts";
import type { Reader } from "./zip-read.ts";

const bufReader = (b: Uint8Array): Reader => ({ size: b.length, read: async (o, l) => b.subarray(o, o + l) });
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const bytes = (...n: number[]) => new Uint8Array(n);

async function phone() {
  const raw = new DatabaseSync(":memory:");
  let failOn: string | null = null;
  const db = {
    raw,
    failOn: (sql: string | null) => void (failOn = sql),
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).all(...p) as T[]; },
    async runAsync(sql: string, ...p: (string | number | null)[]) {
      if (failOn && sql.includes(failOn)) throw new Error("boom");
      return raw.prepare(sql).run(...p);
    },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec("BEGIN");
      try { await fn(); raw.exec("COMMIT"); } catch (e) { raw.exec("ROLLBACK"); throw e; }
    },
  };
  await migrateDb(db);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "restore-"));
  let free: number | null = null;
  const p = (a: string, n = "") => path.join(root, a, n);
  const store: Store & { root: string; setFree(n: number | null): void; files(a: "photos" | "audio" | "tmp"): Record<string, number[]> } = {
    root,
    setFree: (n) => void (free = n),
    freeSpace: () => free,
    reset(a) { fs.rmSync(p(a), { recursive: true, force: true }); fs.mkdirSync(p(a), { recursive: true }); },
    remove(a) { fs.rmSync(p(a), { recursive: true, force: true }); },
    list: (a) => (fs.existsSync(p(a)) ? fs.readdirSync(p(a)) : []),
    exists: (a, n) => fs.existsSync(p(a, n)),
    read: async (a, n) => (fs.existsSync(p(a, n)) ? new Uint8Array(fs.readFileSync(p(a, n))) : null),
    write: async (a, n, b) => { fs.mkdirSync(p(a), { recursive: true }); fs.writeFileSync(p(a, n), b); },
    move: async (f, t, n, tn) => { fs.mkdirSync(p(t), { recursive: true }); fs.renameSync(p(f, n), p(t, tn)); },
    delete: (a, n) => fs.rmSync(p(a, n)),
    files: (a) => Object.fromEntries(store.list(a).map((n) => [n, [...fs.readFileSync(p(a, n))]])),
  };
  store.reset("photos");
  store.reset("audio");
  return { db: db as RestoreDb & typeof db, store };
}

type Ph = Awaited<ReturnType<typeof phone>>;
const babyIdOf = (ph: Ph) => (ph.db.raw.prepare("SELECT id FROM baby").get() as { id: string }).id;
const exportOf = (ph: Ph, now?: Date) => exportData(ph.db, babyIdOf(ph), now);

async function seed(ph: Awaited<ReturnType<typeof phone>>) {
  ph.db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e1','2026-01-05','diary','first',NULL,'2026-01-05T10:00:00Z','b1');
    INSERT INTO entry VALUES ('e2','2026-02-01','milestone','later','first_smile','2026-02-01T10:00:00Z','b1');
    INSERT INTO photo VALUES ('p1','e1','${U(1)}.jpg',0),('p2','e1','${U(2)}.jpg',1);
    INSERT INTO audio VALUES ('a1','e2','${U(3)}.m4a',1000);
    INSERT INTO vaccine_record VALUES ('b1','hepb-1','2026-01-02','e1','n');`);
  await ph.store.write("photos", `${U(1)}.jpg`, bytes(0x50, 0x4b, 0x03, 0x04, 1)); // zip signatures in a payload
  await ph.store.write("photos", `${U(2)}.jpg`, bytes(0x50, 0x4b, 0x07, 0x08, 2));
  await ph.store.write("audio", `${U(3)}.m4a`, bytes(3, 3, 3));
}

async function backupOf(ph: Awaited<ReturnType<typeof phone>>) {
  const data = await exportOf(ph, new Date("2026-03-01T00:00:00Z"));
  const files = [
    ...data.photos.map((r) => ({ path: `photos/${r.file_name}`, read: async () => (await ph.store.read("photos", String(r.file_name)))! })),
    ...data.audio.map((r) => ({ path: `audio/${r.file_name}`, read: async () => (await ph.store.read("audio", String(r.file_name)))! })),
  ];
  const chunks: Uint8Array[] = [];
  await writeZip(data, files, async (c) => void chunks.push(c));
  return new Uint8Array(Buffer.concat(chunks));
}

const code = (c: string) => (e: unknown) => e instanceof RestoreError && e.code === c;
const snapshot = async (ph: Awaited<ReturnType<typeof phone>>) => ({
  data: JSON.parse(JSON.stringify({ ...(await exportOf(ph)), exportedAt: "" }).replaceAll(`"${babyIdOf(ph)}"`, '"BABY"')), // the baby id is new on every restore
  photos: ph.store.files("photos"),
  audio: ph.store.files("audio"),
});

test("round trip: export -> restore on an empty phone -> export is the same", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const b = await phone();
  const backup = await openBackup(bufReader(zip));
  assert.deepEqual(backup.summary, { exportedAt: "2026-03-01T00:00:00.000Z", babyName: "Mia", entries: 2, photos: 2, audio: 1, mediaBytes: 13 });
  const progress: number[] = [];
  const r = await restoreBackup(b.db, b.store, backup, (d) => progress.push(d));
  assert.equal(r.baby.id, babyIdOf(b));
  assert.deepEqual(r, { baby: { id: r.baby.id, name: "Mia", birth_date: "2026-01-01", due_date: null, country: "US", show_leaps: true }, entries: 2, photos: 2, audio: 1, vaccines: 1, missing: [] });
  assert.deepEqual(progress, [0, 1, 2, 3]);
  assert.deepEqual(await snapshot(b), await snapshot(a));
  assert.equal(b.store.exists("tmp", ""), false);
});

test("reads an MVP stored backup", async () => {
  const data = { format: "babydiary-export", version: 1, exportedAt: "x", baby: { id: 1, name: "Kai", birth_date: "2025-05-05", due_date: null, country: "VN", show_leaps: 0 },
    entries: [{ id: "e1", date: "2025-06-01", category: "diary", note: null, milestone_tag: null, created_at: "t" }],
    photos: [{ id: "p", entry_id: "e1", file_name: `${U(1)}.jpg`, position: 0 }], audio: [], vaccineRecords: [] };
  const zip = zipSync({ "data.json": [new TextEncoder().encode(JSON.stringify(data)), { level: 0 }], [`photos/${U(1)}.jpg`]: [bytes(1, 2, 3), { level: 0 }] });
  const ph = await phone();
  const r = await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)));
  assert.equal(r.photos, 1);
  assert.deepEqual(ph.store.files("photos"), { [`${U(1)}.jpg`]: [1, 2, 3] });
});

test("not a zip, truncated, newer, bad names", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  await assert.rejects(openBackup(bufReader(new TextEncoder().encode("hello"))), code("notBackup"));
  await assert.rejects(openBackup(bufReader(zip.subarray(0, zip.length - 100))), code("notBackup"));
  await assert.rejects(openBackup(bufReader(zipSync({ "x.txt": new Uint8Array(3) }))), code("notBackup"));

  const mk = (patch: Record<string, unknown>, files: Record<string, Uint8Array> = {}) => {
    const d = { format: "babydiary-export", version: 1, exportedAt: "x", baby: { name: "K", birth_date: "2025-05-05", due_date: null, country: "VN", show_leaps: 1 }, entries: [{ id: "e1", date: "2025-06-01", category: "diary", note: null, milestone_tag: null, created_at: "t" }], photos: [], audio: [], vaccineRecords: [], ...patch };
    return bufReader(zipSync({ "data.json": new TextEncoder().encode(JSON.stringify(d)), ...files }));
  };
  await assert.rejects(openBackup(mk({ format: "other" })), code("notBackup"));
  await assert.rejects(openBackup(mk({ version: 2 })), code("newer"));
  await assert.rejects(openBackup(mk({ version: 0 })), code("damaged"));
  await assert.rejects(openBackup(mk({ baby: null })), code("damaged"));
  await assert.rejects(openBackup(mk({ photos: [{ id: "p", entry_id: "e1", file_name: "../x.jpg", position: 0 }] }, { "photos/../x.jpg": bytes(1) })), code("damaged"));
  await assert.rejects(openBackup(mk({ audio: [{ id: "p", entry_id: "e1", file_name: `${U(1)}.jpg`, duration_ms: 1 }] })), code("damaged"));
  await assert.rejects(openBackup(mk({ photos: [{ id: "p", entry_id: "nope", file_name: `${U(1)}.jpg`, position: 0 }] })), code("damaged"));
  const e1 = { id: "e1", date: "2026-02-30", category: "diary", note: null, milestone_tag: null, created_at: "t" };
  await assert.rejects(openBackup(mk({ entries: [e1] })), code("damaged"));
  await assert.rejects(openBackup(mk({ baby: { name: "K", birth_date: "2026-02-30", due_date: null, country: "VN", show_leaps: 1 } })), code("damaged"));
  await assert.rejects(openBackup(mk({ photos: [{ id: "p", entry_id: "e1", file_name: `${U(1)}.jpg`.toUpperCase(), position: 0 }] })), code("damaged"));
  await assert.rejects(openBackup(mk({ entries: [{ id: "e1", date: "2025-6-1", category: "diary", note: null, milestone_tag: null, created_at: "t" }] })), code("damaged"));
});

test("a corrupt media CRC fails before anything changes", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const needle = Buffer.from(bytes(0x50, 0x4b, 0x03, 0x04, 1));
  const i = Buffer.from(zip).indexOf(needle);
  assert.ok(i > 0);
  zip[i + 4] ^= 1;
  const ph = await phone();
  ph.db.raw.exec("INSERT INTO baby VALUES ('old','Old','2020-01-01',NULL,'US',1)");
  await ph.store.write("photos", `${U(9)}.jpg`, bytes(9));
  await assert.rejects(restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip))), code("damaged"));
  assert.equal((await exportOf(ph)).baby?.name, "Old");
  assert.deepEqual(Object.keys(ph.store.files("photos")), [`${U(9)}.jpg`]);
  assert.deepEqual(ph.store.list("tmp"), []);
});

test("failure mid-transaction keeps old rows and files, removes only new files", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const ph = await phone();
  ph.db.raw.exec("INSERT INTO baby VALUES ('old','Old','2020-01-01',NULL,'US',1); INSERT INTO entry VALUES ('o1','2020-02-02','diary','old',NULL,'t','old')");
  await ph.store.write("photos", `${U(9)}.jpg`, bytes(9));
  ph.db.failOn("INSERT INTO audio");
  await assert.rejects(restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip))), /boom/);
  assert.equal((await exportOf(ph)).entries.length, 1);
  assert.equal((await exportOf(ph)).baby?.name, "Old");
  assert.deepEqual(Object.keys(ph.store.files("photos")), [`${U(9)}.jpg`]);
  assert.deepEqual(ph.store.list("audio"), []);
});

test("restoring onto the phone that made the backup keeps its files; unreferenced media goes after commit", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  await a.store.write("photos", `${U(8)}.jpg`, bytes(8)); // nothing references it
  // a failed restore must not delete it
  a.db.failOn("INSERT INTO photo");
  await assert.rejects(restoreBackup(a.db, a.store, await openBackup(bufReader(zip))), /boom/);
  assert.ok(a.store.exists("photos", `${U(8)}.jpg`));
  assert.ok(a.store.exists("photos", `${U(1)}.jpg`));
  a.db.failOn(null);
  const r = await restoreBackup(a.db, a.store, await openBackup(bufReader(zip)));
  assert.equal(r.photos, 2);
  assert.deepEqual(Object.keys(a.store.files("photos")).sort(), [`${U(1)}.jpg`, `${U(2)}.jpg`]);
  assert.deepEqual(a.store.files("photos")[`${U(1)}.jpg`], [0x50, 0x4b, 0x03, 0x04, 1]);
});

test("same name with different content is stored under a new name, never overwritten", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const ph = await phone();
  await ph.store.write("photos", `${U(1)}.jpg`, bytes(7, 7));
  const r = await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)), undefined, () => U(50));
  assert.equal(r.photos, 2);
  const names = (ph.db.raw.prepare("SELECT file_name FROM photo ORDER BY position").all() as { file_name: string }[]).map((x) => x.file_name);
  assert.deepEqual(names, [`${U(50)}.jpg`, `${U(2)}.jpg`]);
  assert.deepEqual(ph.store.files("photos")[`${U(50)}.jpg`], [0x50, 0x4b, 0x03, 0x04, 1]);
  assert.equal(ph.store.exists("photos", `${U(1)}.jpg`), false); // the old one was unreferenced: removed only after commit
});

test("a missing file drops its row and is reported with the entry date", async () => {
  const a = await phone();
  await seed(a);
  fs.rmSync(path.join(a.store.root, "photos", `${U(2)}.jpg`));
  fs.rmSync(path.join(a.store.root, "audio", `${U(3)}.m4a`));
  const zip = await backupOf(a); // exporter skips unreadable files
  const ph = await phone();
  const r = await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)));
  assert.deepEqual(r.missing, [{ kind: "photo", date: "2026-01-05" }, { kind: "audio", date: "2026-02-01" }]);
  assert.equal(r.entries, 2);
  assert.equal(r.photos, 1);
  assert.equal(r.audio, 0);
  // a file already on the phone keeps its row
  const b = await phone();
  await b.store.write("photos", `${U(2)}.jpg`, bytes(1));
  assert.equal((await restoreBackup(b.db, b.store, await openBackup(bufReader(zip)))).photos, 2);
});

test("no space", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const ph = await phone();
  ph.store.setFree(5);
  await assert.rejects(restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip))), code("noSpace"));
  ph.store.setFree(null); // unknown: continue
  await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)));
});

test("one restore at a time", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const ph = await phone();
  const backup = await openBackup(bufReader(zip));
  const first = restoreBackup(ph.db, ph.store, backup);
  await assert.rejects(restoreBackup(ph.db, ph.store, backup), /already running/);
  await first;
  await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)));
});

test("rows land under a fresh baby id that matches the baby table", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const ph = await phone();
  const r = await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)), undefined, () => U(60));
  assert.equal(r.baby.id, U(60)); // not 'b1' from the file
  const q = (sql: string) => ph.db.raw.prepare(sql).all().map((x) => ({ ...x }));
  assert.deepEqual(q("SELECT id FROM baby"), [{ id: U(60) }]);
  assert.deepEqual(q("SELECT DISTINCT baby_id FROM entry"), [{ baby_id: U(60) }]);
  assert.deepEqual(q("SELECT baby_id FROM vaccine_record"), [{ baby_id: U(60) }]);
  assert.equal(q("SELECT 1 FROM entry").length, 2);
});
