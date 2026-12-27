import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { deleteBaby, getBabies, logVaccinesDone, saveBaby, saveEntry, countEntries, type Baby } from "./db.ts";
import { addGrowth } from "./growth.ts";
import { addFood } from "./food.ts";
import { addHealth } from "./health.ts";
import { removeBaby } from "./delete-baby.ts";
import { DRAFT_KEY, unreferenced, type Draft, type Files } from "./draft.ts";
import { nameMatches } from "./delete-baby-name.ts";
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
const mia: Baby = { id: "A", name: "Mia", birth_date: "2026-01-01", due_date: null, country: "US", show_leaps: true };
const leo: Baby = { id: "B", name: "Leo", birth_date: "2026-01-01", due_date: null, country: "VN", show_leaps: false };
const e = (id: string, date: string, extra: object = {}) => ({ id, date, category: "diary" as const, note: id, milestone_tag: null, photos: [], audio: null, ...extra });
async function two() {
  const db = await open();
  await saveBaby(db, mia);
  await saveBaby(db, leo);
  await saveEntry(db, "A", e("a1", "2026-03-05", { photos: ["a.jpg", "a2.jpg"], audio: { file_name: "a.m4a", duration_ms: 1 } }), ["pa", "pa2"], "aa");
  await saveEntry(db, "B", e("b1", "2026-03-05", { photos: ["b.jpg"], audio: { file_name: "b.m4a", duration_ms: 1 } }), ["pb"], "ab");
  await logVaccinesDone(db, "A", [{ id: "x", name: "X" }], "2026-03-07", null, "va");
  await logVaccinesDone(db, "B", [{ id: "x", name: "X" }], "2026-03-07", null, "vb");
  await addHealth(db, { id: "ha", baby_id: "A", at: "2026-03-07T10:00", kind: "symptom", temp_c: null, text: "cough", note: null });
  await addHealth(db, { id: "hb", baby_id: "B", at: "2026-03-07T10:00", kind: "symptom", temp_c: null, text: "cough", note: null });
  await addFood(db, { id: "fa", baby_id: "A", name: "Pear", first_date: "2026-07-01", reaction: true, note: null });
  await addFood(db, { id: "fb", baby_id: "B", name: "Pear", first_date: "2026-07-01", reaction: false, note: null });
  await addGrowth(db, { id: "ga", baby_id: "A", date: "2026-07-01", weight_g: 3500, length_mm: null, head_mm: null, note: null });
  await addGrowth(db, { id: "gb", baby_id: "B", date: "2026-07-01", weight_g: 3500, length_mm: null, head_mm: null, note: null });
  return db;
}
const dump = (db: Awaited<ReturnType<typeof open>>) =>
  ["baby", "entry", "photo", "audio", "vaccine_record"].map((t) => db.raw.prepare(`SELECT * FROM ${t} ORDER BY 1`).all());
const sorted = (a: string[]) => [...a].sort();

test("deleteBaby removes only that baby's rows and returns its files", async () => {
  const db = await two();
  const vrB = dump(db)[4];
  const files = await deleteBaby(db, "A");
  assert.deepEqual({ photos: sorted(files.photos), audio: files.audio }, { photos: ["a.jpg", "a2.jpg"], audio: ["a.m4a"] });
  assert.deepEqual((await getBabies(db)).map((b) => b.id), ["B"]);
  assert.equal(await countEntries(db), 2); // b1 and its vaccine entry
  assert.deepEqual(db.raw.prepare("SELECT file_name FROM photo").all().map((r) => r.file_name), ["b.jpg"]);
  assert.deepEqual(db.raw.prepare("SELECT file_name FROM audio").all().map((r) => r.file_name), ["b.m4a"]);
  assert.deepEqual(db.raw.prepare("SELECT * FROM vaccine_record").all(), vrB.filter((r: any) => r.baby_id === "B"));
  assert.deepEqual(db.raw.prepare("SELECT id FROM health_log").all().map((r) => r.id), ["hb"]); // by cascade
  assert.deepEqual(db.raw.prepare("SELECT id FROM food").all().map((r) => r.id), ["fb"]);
  assert.deepEqual(db.raw.prepare("SELECT id FROM growth").all().map((r) => r.id), ["gb"]);
  assert.deepEqual(db.raw.prepare("PRAGMA foreign_key_check").all(), []);
});

test("deleteBaby refuses the last baby and an unknown id", async () => {
  const db = await two();
  await assert.rejects(deleteBaby(db, "nope"));
  await deleteBaby(db, "A");
  const before = dump(db);
  await assert.rejects(deleteBaby(db, "B"));
  assert.deepEqual(dump(db), before);
});

test("deleteBaby failing mid-transaction changes nothing", async () => {
  const db = await two();
  const before = dump(db);
  const bad = { ...db, async runAsync(sql: string, ...p: P): Promise<unknown> { await db.runAsync(sql, ...p); throw new Error("boom"); } };
  await assert.rejects(deleteBaby(bad, "A"));
  assert.deepEqual(dump(db), before);
});

const draftOf = (o: Partial<Draft>): Draft => ({ v: 1, entryId: "d1", isNew: true, babyId: "A", date: "2026-03-09", category: "diary", tag: null, note: "x", photos: [], voice: null, added: { photos: ["d.jpg"], audio: ["d.m4a"] }, ...o });
function setup(db: Awaited<ReturnType<typeof open>>, d: Draft | null, settled?: () => Promise<void>) {
  const kv = new Map<string, string>(d ? [[DRAFT_KEY, JSON.stringify(d)]] : []);
  const dropped: { photos: string[]; audio: string[] }[] = [];
  const deps = {
    kv: { getItemSync: (k: string) => kv.get(k) ?? null, setItemSync: (k: string, v: string) => void kv.set(k, v), removeItemSync: (k: string) => void kv.delete(k) },
    drop: async (f: Files) => void dropped.push(await unreferenced(db, f)), // like dropFiles
    settled,
  };
  return { kv, dropped, deps };
}

test("removeBaby clears the baby's own draft and drops its added files", async () => {
  const db = await two();
  const s = setup(db, draftOf({}));
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.equal(s.kv.has(DRAFT_KEY), false);
  assert.deepEqual(sorted(s.dropped[0].photos), ["a.jpg", "a2.jpg", "d.jpg"]);
  assert.deepEqual(sorted(s.dropped[0].audio), ["a.m4a", "d.m4a"]);
});

test("removeBaby clears an edit draft of one of its entries", async () => {
  const db = await two();
  const s = setup(db, draftOf({ entryId: "a1", isNew: false, babyId: "B" })); // entry's baby decides
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.equal(s.kv.has(DRAFT_KEY), false);
});

test("removeBaby leaves the other baby's draft and files alone", async () => {
  const db = await two();
  const s = setup(db, draftOf({ babyId: "B" }));
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.equal(s.kv.has(DRAFT_KEY), true);
  assert.deepEqual(sorted(s.dropped[0].photos), ["a.jpg", "a2.jpg"]);
});

test("removeBaby of the second baby leaves everything of the first", async () => {
  const db = await two();
  const rows = (id: string) =>
    [
      "SELECT * FROM baby WHERE id = ?",
      "SELECT * FROM entry WHERE baby_id = ?",
      "SELECT p.* FROM photo p JOIN entry e ON e.id = p.entry_id WHERE e.baby_id = ?",
      "SELECT a.* FROM audio a JOIN entry e ON e.id = a.entry_id WHERE e.baby_id = ?",
      "SELECT * FROM vaccine_record WHERE baby_id = ?",
      "SELECT * FROM health_log WHERE baby_id = ?",
      "SELECT * FROM food WHERE baby_id = ?",
      "SELECT * FROM growth WHERE baby_id = ?",
    ].map((q) => db.raw.prepare(`${q} ORDER BY 1`).all(id));
  const before = rows("A");
  const s = setup(db, draftOf({ babyId: "B" }));
  await removeBaby(db, leo, await getBabies(db), s.deps);
  assert.deepEqual(rows("A"), before);
  assert.deepEqual(rows("B").flat(), []);
  assert.equal(s.kv.has(DRAFT_KEY), false);
  assert.deepEqual(sorted(s.dropped[0].photos), ["b.jpg", "d.jpg"]);
  assert.deepEqual(sorted(s.dropped[0].audio), ["b.m4a", "d.m4a"]);
});

test("removeBaby keeps a file the other baby's row still uses", async () => {
  const db = await two();
  const s = setup(db, draftOf({ added: { photos: ["b.jpg"], audio: [] } }));
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.deepEqual(sorted(s.dropped[0].photos), ["a.jpg", "a2.jpg"]);
});

test("removeBaby leaves an edit draft of the other baby's entry alone", async () => {
  const db = await two();
  const s = setup(db, draftOf({ entryId: "b1", isNew: false, babyId: "B" }));
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.equal(s.kv.has(DRAFT_KEY), true);
});

test("removeBaby: the edited entry's baby wins over the draft's own baby id", async () => {
  const db = await two();
  const s = setup(db, draftOf({ entryId: "b1", isNew: false, babyId: null })); // null = first baby (Mia), but b1 is Leo's
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.equal(s.kv.has(DRAFT_KEY), true);
});

test("removeBaby: a broken kv-store never keeps the files", async () => {
  const db = await two();
  const s = setup(db, draftOf({}));
  s.deps.kv.removeItemSync = () => { throw new Error("kv"); };
  await removeBaby(db, mia, await getBabies(db), s.deps);
  assert.deepEqual(sorted(s.dropped[0].photos), ["a.jpg", "a2.jpg", "d.jpg"]);
});

test("removeBaby waits for a running export", async () => {
  const db = await two();
  let release!: () => void;
  const s = setup(db, null, () => new Promise<void>((r) => (release = r)));
  const p = removeBaby(db, mia, await getBabies(db), s.deps);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(await countEntries(db, "A"), 2);
  release();
  await p;
  assert.equal(await countEntries(db, "A"), 0);
});

test("removeBaby: when the DB delete fails nothing is deleted and the draft stays", async () => {
  const only = await open();
  await saveBaby(only, mia);
  const s2 = setup(only, draftOf({}));
  await assert.rejects(removeBaby(only, mia, [mia], s2.deps)); // the only baby: refused
  assert.equal(s2.kv.has(DRAFT_KEY), true);
  assert.deepEqual(s2.dropped, []);
});

test("nameMatches trims, ignores case and Unicode form", () => {
  assert.equal(nameMatches("  mia ", "Mia"), true);
  assert.equal(nameMatches("Mi", "Mia"), false);
  assert.equal(nameMatches("", ""), false);
  assert.equal(nameMatches("Việt".normalize("NFD"), "Việt"), true);
});
