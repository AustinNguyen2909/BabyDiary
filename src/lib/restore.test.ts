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
const exportOf = (ph: Ph, now?: Date) => exportData(ph.db, now);

async function seed(ph: Awaited<ReturnType<typeof phone>>) {
  ph.db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e1','2026-01-05','diary','first',NULL,'2026-01-05T10:00:00Z','b1');
    INSERT INTO entry VALUES ('e2','2026-02-01','milestone','later','first_smile','2026-02-01T10:00:00Z','b1');
    INSERT INTO photo VALUES ('p1','e1','${U(1)}.jpg',0),('p2','e1','${U(2)}.jpg',1);
    INSERT INTO audio VALUES ('a1','e2','${U(3)}.m4a',1000);
    INSERT INTO vaccine_record VALUES ('b1','hepb-1','2026-01-02','e1','n');
    INSERT INTO health_log VALUES ('h1','b1','2026-01-06T14:05','temperature',37.5,NULL,'after nap'),('h2','b1','2026-01-06T09:00','medicine',NULL,'drops',NULL);
    INSERT INTO food VALUES ('f1','b1','Pear','2026-01-07',1,'rash');
    INSERT INTO growth VALUES ('g1','b1','2026-01-08',3500,NULL,350,'n');`);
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
  data: { ...(await exportOf(ph)), exportedAt: "" },
  photos: ph.store.files("photos"),
  audio: ph.store.files("audio"),
});

test("round trip: export -> restore on an empty phone -> export is the same", async () => {
  const a = await phone();
  await seed(a);
  const zip = await backupOf(a);
  const b = await phone();
  const backup = await openBackup(bufReader(zip));
  assert.deepEqual(backup.summary, { exportedAt: "2026-03-01T00:00:00.000Z", babyNames: ["Mia"], entries: 2, photos: 2, audio: 1, mediaBytes: 13 });
  const progress: number[] = [];
  const r = await restoreBackup(b.db, b.store, backup, (d) => progress.push(d));
  assert.deepEqual(r, { babies: [{ id: "b1", name: "Mia", birth_date: "2026-01-01", due_date: null, country: "US", show_leaps: true }], entries: 2, photos: 2, audio: 1, vaccines: 1, missing: [] });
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
  await assert.rejects(openBackup(mk({ version: 3 })), code("newer"));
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
  assert.equal((await exportOf(ph)).babies[0].name, "Old");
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
  assert.equal((await exportOf(ph)).babies[0].name, "Old");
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

const E = (id: string, baby_id: unknown, date = "2026-01-05") => ({ id, baby_id, date, category: "diary", note: null, milestone_tag: null, created_at: `t${id}` });
const B = (id: unknown, name = "K") => ({ id, name, birth_date: "2025-05-05", due_date: null, country: "VN", show_leaps: 1 });
const V = (baby_id: unknown, schedule_item_id = "hepb-1") => ({ baby_id, schedule_item_id, done_date: "2026-01-02", entry_id: null, note: null });
const zipOfJson = (d: unknown, files: Record<string, Uint8Array> = {}) => bufReader(zipSync({ "data.json": new TextEncoder().encode(JSON.stringify(d)), ...files }));
const v2 = (patch: Record<string, unknown> = {}) => zipOfJson({ format: "babydiary-export", version: 2, exportedAt: "x", babies: [B("A"), B("B", "L")], entries: [E("e1", "A"), E("e2", "B")], photos: [], audio: [], vaccineRecords: [V("A"), V("B")], ...patch });

test("a v1 backup restores under one fresh id, ignoring any baby_id in it", async () => {
  const d = { format: "babydiary-export", version: 1, exportedAt: "x", baby: { ...B("old", "Kai") },
    entries: [E("e1", "zzz"), E("e2", undefined, "2026-01-06")], photos: [], audio: [], vaccineRecords: [{ ...V("whatever"), baby_id: undefined }] };
  const ph = await phone();
  const r = await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zipSync({ "data.json": new TextEncoder().encode(JSON.stringify(d)) }))), undefined, () => U(60));
  assert.deepEqual(r.babies.map((b) => b.id), [U(60)]);
  const q = (sql: string) => ph.db.raw.prepare(sql).all().map((x) => ({ ...x }));
  assert.deepEqual(q("SELECT id FROM baby"), [{ id: U(60) }]);
  assert.deepEqual(q("SELECT DISTINCT baby_id FROM entry"), [{ baby_id: U(60) }]);
  assert.deepEqual(q("SELECT baby_id FROM vaccine_record"), [{ baby_id: U(60) }]);
  assert.equal(q("SELECT 1 FROM entry").length, 2);
});

async function twoBabies() {
  const a = await phone();
  await seed(a);
  a.db.raw.exec(`
    INSERT INTO baby VALUES ('b2','Leo','2026-02-01','2026-01-20','VN',0);
    INSERT INTO entry VALUES ('e3','2026-01-05','diary','leo',NULL,'2026-01-05T10:00:00Z','b2');
    INSERT INTO photo VALUES ('p3','e3','${U(4)}.jpg',0);
    INSERT INTO audio VALUES ('a2','e3','${U(5)}.m4a',5);
    INSERT INTO vaccine_record VALUES ('b2','hepb-1','2026-02-02',NULL,NULL);`);
  await a.store.write("photos", `${U(4)}.jpg`, bytes(4));
  await a.store.write("audio", `${U(5)}.m4a`, bytes(5, 5));
  return a;
}

test("round trip with two babies keeps ids, order and every row", async () => {
  const a = await twoBabies();
  const zip = await backupOf(a);
  const backup = await openBackup(bufReader(zip));
  assert.deepEqual(backup.summary.babyNames, ["Mia", "Leo"]);
  const b = await phone();
  const r = await restoreBackup(b.db, b.store, backup);
  assert.deepEqual(r.babies.map((x) => [x.id, x.name, x.show_leaps]), [["b1", "Mia", true], ["b2", "Leo", false]]);
  assert.deepEqual(await snapshot(b), await snapshot(a));
  assert.equal((await exportOf(b)).vaccineRecords.length, 2); // same schedule_item_id, one per baby
  // onto the phone that made it
  const again = await restoreBackup(a.db, a.store, await openBackup(bufReader(zip)));
  assert.deepEqual(again.babies.map((x) => x.id), ["b1", "b2"]);
  assert.deepEqual(await snapshot(a), await snapshot(b));
});

test("a one-baby backup over a phone with two babies leaves only its baby; failure keeps both", async () => {
  const one = await phone();
  await seed(one);
  const zip = await backupOf(one);
  const ph = await twoBabies();
  ph.db.failOn("INSERT INTO audio");
  await assert.rejects(restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip))), /boom/);
  assert.deepEqual((await exportOf(ph)).babies.map((x) => x.name), ["Mia", "Leo"]);
  ph.db.failOn(null);
  await restoreBackup(ph.db, ph.store, await openBackup(bufReader(zip)));
  assert.deepEqual((await exportOf(ph)).babies.map((x) => x.name), ["Mia"]);
});

test("v2 backups: damaged and valid shapes", async () => {
  await openBackup(v2()); // valid, same schedule_item_id for two babies
  const bad = (patch: Record<string, unknown>) => assert.rejects(openBackup(v2(patch)), code("damaged"));
  await assert.rejects(openBackup(zipOfJson({ format: "babydiary-export", version: 2, exportedAt: "x", baby: B("A"), entries: [], photos: [], audio: [], vaccineRecords: [] })), code("damaged"));
  await bad({ babies: undefined });
  await bad({ babies: [] });
  await bad({ babies: [B("A"), B("A")] });
  await bad({ babies: [B(1)] });
  await bad({ babies: [B("")] });
  await bad({ babies: [B(null)] });
  await bad({ babies: [{ ...B("A"), birth_date: "2026-02-30" }, B("B")] });
  await bad({ entries: [E("e1", "nope")] });
  await bad({ entries: [E("e1", undefined)] });
  await bad({ entries: [E("e1", null)] });
  await bad({ vaccineRecords: [V("nope")] });
  await bad({ vaccineRecords: [V(undefined)] });
  await bad({ vaccineRecords: [V(null)] });
  await bad({ vaccineRecords: [V("A"), V("A")] });
  const H = (o: Record<string, unknown> = {}) => ({ id: "h1", baby_id: "A", at: "2026-01-06T14:05", kind: "symptom", temp_c: null, text: "x", note: null, ...o });
  await openBackup(v2({ healthLog: [H(), H({ id: "h2", kind: "temperature", temp_c: 37.5 })] }));
  await bad({ healthLog: "x" });
  await bad({ healthLog: [H(), H()] });
  await bad({ healthLog: [H({ baby_id: "nope" })] });
  await bad({ healthLog: [H({ kind: "fever" })] });
  await bad({ healthLog: [H({ at: "2026-01-06" })] });
  await bad({ healthLog: [H({ at: "2026-02-30T10:00" })] });
  await bad({ healthLog: [H({ at: "2026-01-06T25:00" })] });
  await bad({ healthLog: [H({ temp_c: "37" })] });
  await bad({ healthLog: [H({ text: 5 })] });
  const F = (o: Record<string, unknown> = {}) => ({ id: "f1", baby_id: "A", name: "Pear", first_date: "2026-01-07", reaction: 0, note: null, ...o });
  await openBackup(v2({ food: [F(), F({ id: "f2", reaction: 1, note: "n" })] }));
  await bad({ food: "x" });
  await bad({ food: [F(), F()] });
  await bad({ food: [F({ baby_id: "nope" })] });
  await bad({ food: [F({ name: "  " })] });
  await bad({ food: [F({ name: 3 })] });
  await bad({ food: [F({ first_date: "2026-02-30" })] });
  await bad({ food: [F({ reaction: 2 })] });
  await bad({ food: [F({ reaction: true })] });
  await bad({ food: [F({ note: 5 })] });
  const Gr = (o: Record<string, unknown> = {}) => ({ id: "g1", baby_id: "A", date: "2026-01-08", weight_g: 3500, length_mm: null, head_mm: null, note: null, ...o });
  await openBackup(v2({ growth: [Gr(), Gr({ id: "g2", weight_g: null, head_mm: 350 })] }));
  await bad({ growth: "x" });
  await bad({ growth: [Gr(), Gr()] });
  await bad({ growth: [Gr({ baby_id: "nope" })] });
  await bad({ growth: [Gr({ weight_g: null })] }); // no value at all
  await bad({ growth: [Gr({ weight_g: 0 })] });
  await bad({ growth: [Gr({ weight_g: 3.5 })] });
  await bad({ growth: [Gr({ length_mm: "5" })] });
  await bad({ growth: [Gr({ date: "2026-02-30" })] });
  await bad({ growth: [Gr({ note: 5 })] });
});

test("a backup from before the health log restores with an empty log and clears the old one", async () => {
  const ph = await phone();
  ph.db.raw.exec(`INSERT INTO baby VALUES ('old','Z','2026-01-01',NULL,'US',1);
    INSERT INTO health_log VALUES ('h9','old','2026-01-06T14:05','visit',NULL,NULL,'x');
    INSERT INTO food VALUES ('f9','old','Rice','2026-01-06',0,NULL);
    INSERT INTO growth VALUES ('g9','old','2026-01-06',3500,NULL,NULL,NULL);`);
  await restoreBackup(ph.db, ph.store, await openBackup(v2())); // v2() has no healthLog key
  assert.equal(ph.db.raw.prepare("SELECT COUNT(*) c FROM health_log").get()!.c, 0);
  assert.equal(ph.db.raw.prepare("SELECT COUNT(*) c FROM food").get()!.c, 0);
  assert.equal(ph.db.raw.prepare("SELECT COUNT(*) c FROM growth").get()!.c, 0);
});
