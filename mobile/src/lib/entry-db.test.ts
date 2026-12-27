import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { dayEntries, deleteEntry, getDoneVaccineIds, getEntry, latestEntry, monthSummary, logVaccinesDone, saveEntries, saveEntry } from "./db.ts";
import { migrateDb } from "./schema.ts";

const B = "b1";
type P = (string | number | null)[];
async function open() {
  const raw = new DatabaseSync(":memory:");
  const db = {
    raw,
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async getFirstAsync<T>(sql: string, ...p: P) {
      return (raw.prepare(sql).get(...p) as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, ...p: P) {
      return raw.prepare(sql).all(...p) as T[];
    },
    async runAsync(sql: string, ...p: P) {
      return raw.prepare(sql).run(...p);
    },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec("BEGIN");
      try {
        await fn();
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
  await migrateDb(db);
  raw.exec("INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1)");
  return db;
}
const count = (db: Awaited<ReturnType<typeof open>>, t: string) =>
  (db.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c;

const base = { id: "e1", date: "2026-01-02", category: "diary" as const, note: "hi", milestone_tag: null, audio: null };

test("insert keeps photo order", async () => {
  const db = await open();
  const removed = await saveEntry(db, B, { ...base, photos: ["c.jpg", "a.jpg", "b.jpg"] }, ["p1", "p2", "p3"]);
  assert.deepEqual(removed, { photos: [], audio: [] });
  assert.deepEqual((await getEntry(db, "e1"))?.photos, ["c.jpg", "a.jpg", "b.jpg"]);
  assert.equal(await getEntry(db, "nope"), null);
});

test("update returns removed files and keeps created_at", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, photos: ["a.jpg", "b.jpg"] }, ["p1", "p2"]);
  db.raw.prepare("UPDATE entry SET created_at = 'old'").run();
  const removed = await saveEntry(db, B, { ...base, note: "new", photos: ["b.jpg"] }, ["p3"]);
  assert.deepEqual(removed.photos, ["a.jpg"]);
  const e = await getEntry(db, "e1");
  assert.equal(e?.created_at, "old");
  assert.equal(e?.note, "new");
  assert.deepEqual(e?.photos, ["b.jpg"]);
  assert.equal(count(db, "entry"), 1);
});

test("delete returns files and removes photo rows", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, photos: ["a.jpg", "b.jpg"] }, ["p1", "p2"]);
  assert.deepEqual((await deleteEntry(db, "e1")).photos, ["a.jpg", "b.jpg"]);
  assert.equal(count(db, "photo"), 0);
  assert.equal(count(db, "entry"), 0);
});

test("deleting a vaccine entry undoes the Log Done", async () => {
  const db = await open();
  await logVaccinesDone(db, B, [{ id: "a", name: "A" }, { id: "b", name: "B" }], "2026-01-02", null, "v1");
  await logVaccinesDone(db, B, [{ id: "c", name: "C" }], "2026-01-03", null, "v2");
  await deleteEntry(db, "v1");
  assert.deepEqual([...(await getDoneVaccineIds(db, B))], ["c"]);
});

test("editing a vaccine entry's date moves the logged dose", async () => {
  const db = await open();
  await logVaccinesDone(db, B, [{ id: "a", name: "A" }], "2026-01-02", null, "v1");
  const e = (await getEntry(db, "v1"))!;
  await saveEntry(db, B, { ...e, date: "2026-01-05" }, []);
  const r = db.raw.prepare("SELECT done_date FROM vaccine_record").get() as Record<string, unknown>;
  assert.equal(r.done_date, "2026-01-05");
});

test("failure mid-save rolls back", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, photos: ["a.jpg"], audio: null }, ["p1"]);
  await assert.rejects(
    saveEntry(db, B, { ...base, note: "changed", photos: ["x.jpg", "y.jpg"] }, ["p9", "p9"]), // duplicate photo id
  );
  const e = await getEntry(db, "e1");
  assert.equal(e?.note, "hi");
  assert.deepEqual(e?.photos, ["a.jpg"]);
});

test("latestEntry orders by date then created_at", async () => {
  const db = await open();
  assert.equal(await latestEntry(db, B), null);
  await saveEntry(db, B, { ...base, id: "a", date: "2026-01-05", photos: [] }, []);
  await saveEntry(db, B, { ...base, id: "b", date: "2026-01-09", photos: [] }, []);
  await saveEntry(db, B, { ...base, id: "c", date: "2026-01-09", photos: [] }, []);
  db.raw.prepare("UPDATE entry SET created_at = '2026-01-01' WHERE id = 'b'").run();
  db.raw.prepare("UPDATE entry SET created_at = '2026-01-02' WHERE id = 'c'").run();
  assert.equal((await latestEntry(db, B))?.id, "c");
});

test("mismatched photoIds throws before writing", async () => {
  const db = await open();
  await assert.rejects(saveEntry(db, B, { ...base, photos: ["a.jpg", "b.jpg"] }, ["p1"]));
  assert.equal(count(db, "entry"), 0);
});

const clip = (file_name: string) => ({ file_name, duration_ms: 3000 });

test("audio saved, loaded and removed with its file reported", async () => {
  const db = await open();
  let r = await saveEntry(db, B, { ...base, photos: [], audio: clip("a.m4a") }, [], "au1");
  assert.deepEqual(r, { photos: [], audio: [] });
  assert.deepEqual({ ...(await getEntry(db, "e1"))?.audio }, clip("a.m4a"));
  assert.deepEqual({ ...(await latestEntry(db, B))?.audio }, clip("a.m4a"));
  // same file kept: nothing removed, still one row
  r = await saveEntry(db, B, { ...base, note: "x", photos: [], audio: clip("a.m4a") }, [], "au2");
  assert.deepEqual(r.audio, []);
  assert.equal(count(db, "audio"), 1);
  // replaced
  r = await saveEntry(db, B, { ...base, photos: [], audio: clip("b.m4a") }, [], "au3");
  assert.deepEqual(r.audio, ["a.m4a"]);
  assert.deepEqual({ ...(await getEntry(db, "e1"))?.audio }, clip("b.m4a"));
  // removed
  r = await saveEntry(db, B, { ...base, photos: [], audio: null }, []);
  assert.deepEqual(r.audio, ["b.m4a"]);
  assert.equal((await getEntry(db, "e1"))?.audio, null);
  assert.equal(count(db, "audio"), 0);
});

test("deleteEntry returns the audio file and removes the row", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, photos: ["a.jpg"], audio: clip("a.m4a") }, ["p1"], "au1");
  assert.deepEqual(await deleteEntry(db, "e1"), { photos: ["a.jpg"], audio: ["a.m4a"] });
  assert.equal(count(db, "audio"), 0);
});

test("audio without audioId throws before writing", async () => {
  const db = await open();
  await assert.rejects(saveEntry(db, B, { ...base, photos: [], audio: clip("a.m4a") }, []));
  assert.equal(count(db, "entry"), 0);
});

test("monthSummary groups by date with first photo and audio flag", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, id: "a", date: "2026-03-05", photos: ["x.jpg", "y.jpg"] }, ["p1", "p2"]);
  db.raw.prepare("UPDATE entry SET created_at = '2026-03-05T10:00'").run();
  await saveEntry(db, B, { ...base, id: "b", date: "2026-03-05", photos: ["z.jpg"], audio: { file_name: "v.m4a", duration_ms: 5 } }, ["p3"], "a1");
  db.raw.prepare("UPDATE entry SET created_at = '2026-03-05T09:00' WHERE id = 'b'").run(); // b was inserted later but is older: proves ORDER BY created_at
  await saveEntry(db, B, { ...base, id: "c", date: "2026-03-09", photos: [] }, []);
  await saveEntry(db, B, { ...base, id: "d", date: "2026-04-01", photos: [] }, []);
  assert.deepEqual(await monthSummary(db, B, "2026-03-01", "2026-03-31"), [
    { date: "2026-03-05", count: 2, photo: "z.jpg", hasAudio: true, categories: ["diary"] },
    { date: "2026-03-09", count: 1, photo: null, hasAudio: false, categories: ["diary"] },
  ]);
});

test("monthSummary filters by category and by has-photo", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, id: "a", date: "2026-03-05", category: "milestone", photos: [] }, []);
  await saveEntry(db, B, { ...base, id: "b", date: "2026-03-06", photos: ["z.jpg"] }, ["p1"]);
  const dates = async (f: Parameters<typeof monthSummary>[4]) =>
    (await monthSummary(db, B, "2026-03-01", "2026-03-31", f)).map((r) => r.date);
  assert.deepEqual(await dates("milestone"), ["2026-03-05"]);
  await saveEntry(db, B, { ...base, id: "m", date: "2026-03-06", category: "milestone", photos: [] }, []);
  const ms = await monthSummary(db, B, "2026-03-06", "2026-03-06", "milestone");
  assert.equal(ms[0].photo, null); // the diary photo on that day must not leak into the milestone view
  assert.deepEqual(await dates("photos"), ["2026-03-06"]);
  assert.deepEqual(await dates("vaccine"), []);
  assert.deepEqual(await dates(undefined), ["2026-03-05", "2026-03-06"]);
});

test("monthSummary over several months keeps photo and count per day, with a filter", async () => {
  const db = await open();
  const add = (id: string, date: string, category: "diary" | "milestone", photos: string[]) =>
    saveEntry(db, B, { ...base, id, date, category, photos }, photos.map((f) => `p-${f}`));
  await add("a", "2025-06-10", "milestone", ["before.jpg"]); // before birth
  await add("b", "2025-06-10", "diary", []);
  await add("c", "2026-02-01", "diary", ["feb.jpg"]);
  await add("d", "2026-03-05", "milestone", []);
  const rows = async (f?: Parameters<typeof monthSummary>[4]) =>
    (await monthSummary(db, B, "2025-03-01", "2026-04-31", f)).map((r) => [r.date, r.count, r.photo]);
  assert.deepEqual(await rows(), [["2025-06-10", 2, "before.jpg"], ["2026-02-01", 1, "feb.jpg"], ["2026-03-05", 1, null]]);
  assert.deepEqual(await rows("milestone"), [["2025-06-10", 1, "before.jpg"], ["2026-03-05", 1, null]]);
});

test("monthSummary lists distinct categories in fixed order, respecting the filter", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, id: "a", date: "2026-03-05", category: "health", photos: [] }, []);
  await saveEntry(db, B, { ...base, id: "b", date: "2026-03-05", category: "milestone", photos: ["z.jpg"] }, ["p1"]);
  await saveEntry(db, B, { ...base, id: "c", date: "2026-03-05", category: "health", photos: [] }, []);
  const cats = async (f?: Parameters<typeof monthSummary>[4]) => (await monthSummary(db, B, "2026-03-01", "2026-03-31", f))[0].categories;
  assert.deepEqual(await cats(), ["milestone", "health"]);
  assert.deepEqual(await cats("health"), ["health"]);
  assert.deepEqual(await cats("photos"), ["milestone"]);
});

test("dayEntries returns that day's entries by created_at with media", async () => {
  const db = await open();
  await saveEntry(db, B, { ...base, id: "a", date: "2026-03-05", photos: ["x.jpg", "y.jpg"] }, ["p1", "p2"]);
  await saveEntry(db, B, { ...base, id: "b", date: "2026-03-05", photos: [], audio: { file_name: "v.m4a", duration_ms: 5 } }, [], "a1");
  await saveEntry(db, B, { ...base, id: "c", date: "2026-03-06", photos: ["q.jpg"] }, ["p3"]);
  db.raw.prepare("UPDATE entry SET created_at = '2026-03-05T10:00' WHERE id = 'a'").run();
  db.raw.prepare("UPDATE entry SET created_at = '2026-03-05T09:00' WHERE id = 'b'").run();
  const r = await dayEntries(db, B, "2026-03-05");
  assert.deepEqual(r.map((e) => e.id), ["b", "a"]);
  assert.deepEqual(r[0].audio, { file_name: "v.m4a", duration_ms: 5 });
  assert.deepEqual(r[1].photos, ["x.jpg", "y.jpg"]);
  assert.equal(r[1].audio, null);
  assert.deepEqual(await dayEntries(db, B, "2026-03-07"), []);
});

test("saveEntries: twins are independent, atomic and idempotent", async () => {
  const db = await open();
  db.raw.exec("INSERT INTO baby VALUES ('b2','Leo','2026-01-01',NULL,'US',2)");
  const a = { babyId: B, entry: { ...base, id: "e1", photos: ["a.jpg"], audio: { file_name: "a.m4a", duration_ms: 1 } }, photoIds: ["p1"], audioId: "u1" };
  const b = { babyId: "b2", entry: { ...base, id: "e2", photos: ["b.jpg"], audio: { file_name: "b.m4a", duration_ms: 1 } }, photoIds: ["p2"], audioId: "u2" };
  const bad = { ...b, entry: { ...b.entry, id: "e3" }, photoIds: ["p1"] }; // duplicate photo row id fails inside the transaction
  await assert.rejects(saveEntries(db, [a, bad]));
  assert.equal(count(db, "entry"), 0);
  assert.deepEqual(await saveEntries(db, [a, b]), { photos: [], audio: [] });
  await saveEntries(db, [a, b]); // retry: no duplicates
  assert.equal(count(db, "entry"), 2);
  assert.equal(count(db, "photo"), 2);
  assert.equal(count(db, "audio"), 2);
  assert.equal((await getEntry(db, "e2"))?.baby_id, "b2");
  const edited = await saveEntry(db, B, { ...a.entry, photos: [], audio: null }, []);
  assert.deepEqual(edited, { photos: ["a.jpg"], audio: ["a.m4a"] });
  assert.deepEqual((await getEntry(db, "e2"))?.photos, ["b.jpg"]);
  assert.deepEqual(await deleteEntry(db, "e1"), { photos: [], audio: [] });
  assert.deepEqual(await deleteEntry(db, "e2"), { photos: ["b.jpg"], audio: ["b.m4a"] });
});
