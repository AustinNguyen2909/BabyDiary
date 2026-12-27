import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { bookEntries, yearHasEntries } from "./book.ts";
import { dayEntries, getBabies, getDoneVaccineIds, getEntry, latestEntry, logVaccinesDone, memoryEntries, monthSummary, saveBaby, saveEntry, setAllCountry, setAllShowLeaps, type Baby } from "./db.ts";
import { exportData } from "./export.ts";
import { migrateDb } from "./schema.ts";

type P = (string | number | null)[];
async function open() {
  const raw = new DatabaseSync(":memory:");
  const db = {
    raw,
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string, ...p: P) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string, ...p: P) { return raw.prepare(sql).all(...p) as T[]; },
    async runAsync(sql: string, ...p: P) { return raw.prepare(sql).run(...p); },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec("BEGIN");
      try { await fn(); raw.exec("COMMIT"); } catch (e) { raw.exec("ROLLBACK"); throw e; }
    },
  };
  await migrateDb(db);
  return db;
}
const mia: Baby = { id: "A", name: "Mia", birth_date: "2026-01-01", due_date: "2026-01-20", country: "US", show_leaps: true };
const leo: Baby = { id: "B", name: "Leo", birth_date: "2026-01-01", due_date: null, country: "VN", show_leaps: false };
const e = (id: string, date: string, extra: object = {}) => ({ id, date, category: "diary" as const, note: id, milestone_tag: null, photos: [], audio: null, ...extra });

test("saveBaby edits keep the entries, photos and vaccine records", async () => {
  const db = await open();
  await saveBaby(db, mia);
  await saveEntry(db, "A", e("e1", "2026-02-01", { photos: ["a.jpg"], audio: { file_name: "v.m4a", duration_ms: 1 } }), ["p1"], "au1");
  await logVaccinesDone(db, "A", [{ id: "hepb-1", name: "HepB" }], "2026-02-02", null, "v1");
  await saveBaby(db, { ...mia, name: "Mia Rose", show_leaps: false });
  assert.deepEqual(await getBabies(db), [{ ...mia, name: "Mia Rose", show_leaps: false }]);
  const n = (t: string) => (db.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c;
  assert.deepEqual(["baby", "entry", "photo", "audio", "vaccine_record"].map(n), [1, 2, 1, 1, 1]);
});

async function two() {
  const db = await open();
  await saveBaby(db, mia);
  await saveBaby(db, leo);
  // same days, same schedule item for both
  await saveEntry(db, "A", e("a1", "2026-03-05", { photos: ["a.jpg"], audio: { file_name: "a.m4a", duration_ms: 1 } }), ["pa"], "aa");
  await saveEntry(db, "B", e("b1", "2026-03-05", { category: "milestone", photos: ["b.jpg"] }), ["pb"]);
  await saveEntry(db, "B", e("b2", "2026-03-06"), []);
  db.raw.exec("UPDATE entry SET created_at = '2026-03-05T09:00' WHERE id = 'b1'"); // B's photo would win if it leaked into A's day
  await logVaccinesDone(db, "A", [{ id: "x", name: "X" }, { id: "both", name: "Both" }], "2026-03-07", null, "va");
  await logVaccinesDone(db, "B", [{ id: "both", name: "Both" }], "2026-03-08", null, "vb");
  return db;
}

test("two babies never see each other's rows", async () => {
  const db = await two();
  // monthSummary: count, photo, hasAudio, categories
  assert.deepEqual(await monthSummary(db, "A", "2026-03-05", "2026-03-05"), [{ date: "2026-03-05", count: 1, photo: "a.jpg", hasAudio: true, categories: ["diary"] }]);
  assert.deepEqual(await monthSummary(db, "B", "2026-03-05", "2026-03-05"), [{ date: "2026-03-05", count: 1, photo: "b.jpg", hasAudio: false, categories: ["milestone"] }]);
  assert.deepEqual((await monthSummary(db, "A", "2026-03-01", "2026-03-31", "photos")).map((r) => r.date), ["2026-03-05"]);
  assert.deepEqual((await monthSummary(db, "A", "2026-03-06", "2026-03-06")), []);
  // dayEntries (rows, photos, audio)
  const d = await dayEntries(db, "A", "2026-03-05");
  assert.deepEqual(d.map((x) => [x.id, x.photos, x.audio?.file_name ?? null]), [["a1", ["a.jpg"], "a.m4a"]]);
  assert.deepEqual((await dayEntries(db, "B", "2026-03-05")).map((x) => [x.id, x.photos, x.audio]), [["b1", ["b.jpg"], null]]);
  // latest, vaccines
  assert.equal((await latestEntry(db, "A"))?.id, "va");
  assert.equal((await latestEntry(db, "B"))?.id, "vb");
  assert.deepEqual([...(await getDoneVaccineIds(db, "A"))].sort(), ["both", "x"]);
  assert.deepEqual([...(await getDoneVaccineIds(db, "B"))], ["both"]);
  assert.equal(db.raw.prepare("SELECT COUNT(*) c FROM vaccine_record").get()!.c, 3);
  // book
  assert.deepEqual((await bookEntries(db, "A", "2026-03-01", "2026-03-31")).map((x) => x.id), ["a1", "va"]);
  assert.deepEqual((await bookEntries(db, "B", "2026-03-01", "2026-03-31")).map((x) => [x.id, x.photos]), [["b1", ["b.jpg"]], ["b2", []], ["vb", []]]);
  assert.equal((await bookEntries(db, "A", "2026-03-05", "2026-03-05"))[0].audio?.file_name, "a.m4a");
  assert.equal((await bookEntries(db, "B", "2026-03-05", "2026-03-05"))[0].audio, null);
  const only = await open();
  await saveBaby(only, mia);
  await saveBaby(only, leo);
  await saveEntry(only, "A", e("a1", "2026-03-05"), []);
  assert.equal(await yearHasEntries(only, "A", "2026-01-01", 1, "2026-12-31"), true);
  assert.equal(await yearHasEntries(only, "B", "2026-01-01", 1, "2026-12-31"), false);
  assert.equal(await yearHasEntries(only, "A", "2026-06-01", 1, "2026-12-31"), true); // only an entry from before birth
  // export
  const all = await exportData(db);
  assert.deepEqual(all.babies.map((x) => x.name), ["Mia", "Leo"]);
  assert.deepEqual(all.entries.filter((x) => x.baby_id === "A").map((x) => x.id), ["a1", "va"]);
  assert.deepEqual(all.entries.filter((x) => x.baby_id === "B").map((x) => x.id), ["b1", "b2", "vb"]);
  assert.deepEqual(all.photos.map((x) => x.file_name).sort(), ["a.jpg", "b.jpg"]);
  assert.deepEqual(all.audio.map((x) => x.file_name), ["a.m4a"]);
  assert.deepEqual(all.vaccineRecords.map((x) => `${x.baby_id}:${x.schedule_item_id}`).sort(), ["A:both", "A:x", "B:both"]);
});

test("saving with another baby's id edits the entry but keeps it with its baby", async () => {
  const db = await two();
  await saveEntry(db, "B", e("a1", "2026-03-05", { note: "edited" }), []);
  assert.equal((await getEntry(db, "a1"))?.note, "edited");
  assert.equal((await getEntry(db, "a1"))?.baby_id, "A");
  assert.deepEqual((await dayEntries(db, "A", "2026-03-05")).map((x) => x.id), ["a1"]);
  assert.deepEqual((await dayEntries(db, "B", "2026-03-05")).map((x) => x.id), ["b1"]);
});

test("country and leap windows change every baby and nothing else", async () => {
  const db = await two();
  const entries = () => db.raw.prepare("SELECT * FROM entry ORDER BY id").all();
  const before = entries();
  await setAllCountry(db, "JP");
  assert.deepEqual(await getBabies(db), [{ ...mia, country: "JP" }, { ...leo, country: "JP" }]);
  await setAllShowLeaps(db, false);
  assert.deepEqual(await getBabies(db), [{ ...mia, country: "JP", show_leaps: false }, { ...leo, country: "JP" }]);
  await setAllShowLeaps(db, true);
  assert.deepEqual(await getBabies(db), [{ ...mia, country: "JP" }, { ...leo, country: "JP", show_leaps: true }]);
  assert.deepEqual(entries(), before);
});

test("getBabies returns every baby in insertion order", async () => {
  const db = await open();
  assert.deepEqual(await getBabies(db), []);
  await saveBaby(db, leo);
  await saveBaby(db, mia);
  await saveBaby(db, { ...leo, name: "Leo 2" });
  assert.deepEqual((await getBabies(db)).map((b) => b.name), ["Leo 2", "Mia"]);
});

test("memoryEntries returns only this baby's diary and milestone entries on the dates", async () => {
  const db = await open();
  await saveBaby(db, mia);
  await saveBaby(db, leo);
  await saveEntry(db, "A", e("d1", "2026-02-01", { photos: ["x.jpg", "y.jpg"] }), ["p1", "p2"]);
  await saveEntry(db, "A", e("m1", "2026-02-01", { category: "milestone", milestone_tag: "first_smile" }), []);
  await saveEntry(db, "A", e("h1", "2026-02-01", { category: "health" }), []);
  await saveEntry(db, "A", e("v1", "2026-02-01", { category: "vaccine" }), []);
  await saveEntry(db, "A", e("d2", "2026-03-01"), []);
  await saveEntry(db, "B", e("b1", "2026-02-01", { photos: ["z.jpg"] }), ["p3"]);
  const rows = await memoryEntries(db, "A", ["2026-02-01", "2026-04-01"]);
  assert.deepEqual(rows.map((r) => [r.id, r.photo]), [["d1", "x.jpg"], ["m1", null]]);
  assert.deepEqual(await memoryEntries(db, "A", []), []);
});
