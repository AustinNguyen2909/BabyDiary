import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { deleteEntry, getEntry, latestEntry, monthSummary, logVaccinesDone, saveEntry } from "./db.ts";
import { migrateDb } from "./schema.ts";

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
  return db;
}
const count = (db: Awaited<ReturnType<typeof open>>, t: string) =>
  (db.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c;

const base = { id: "e1", date: "2026-01-02", category: "diary" as const, note: "hi", milestone_tag: null, audio: null };

test("insert keeps photo order", async () => {
  const db = await open();
  const removed = await saveEntry(db, { ...base, photos: ["c.jpg", "a.jpg", "b.jpg"] }, ["p1", "p2", "p3"]);
  assert.deepEqual(removed, { photos: [], audio: [] });
  assert.deepEqual((await getEntry(db, "e1"))?.photos, ["c.jpg", "a.jpg", "b.jpg"]);
  assert.equal(await getEntry(db, "nope"), null);
});

test("update returns removed files and keeps created_at", async () => {
  const db = await open();
  await saveEntry(db, { ...base, photos: ["a.jpg", "b.jpg"] }, ["p1", "p2"]);
  db.raw.prepare("UPDATE entry SET created_at = 'old'").run();
  const removed = await saveEntry(db, { ...base, note: "new", photos: ["b.jpg"] }, ["p3"]);
  assert.deepEqual(removed.photos, ["a.jpg"]);
  const e = await getEntry(db, "e1");
  assert.equal(e?.created_at, "old");
  assert.equal(e?.note, "new");
  assert.deepEqual(e?.photos, ["b.jpg"]);
  assert.equal(count(db, "entry"), 1);
});

test("delete returns files and removes photo rows", async () => {
  const db = await open();
  await saveEntry(db, { ...base, photos: ["a.jpg", "b.jpg"] }, ["p1", "p2"]);
  assert.deepEqual((await deleteEntry(db, "e1")).photos, ["a.jpg", "b.jpg"]);
  assert.equal(count(db, "photo"), 0);
  assert.equal(count(db, "entry"), 0);
});

test("deleting a vaccine entry keeps the vaccine record", async () => {
  const db = await open();
  await logVaccinesDone(db, [{ id: "a", name: "A" }], "2026-01-02", null, "v1");
  await deleteEntry(db, "v1");
  const r = db.raw.prepare("SELECT * FROM vaccine_record").get() as Record<string, unknown>;
  assert.equal(r.entry_id, null);
});

test("failure mid-save rolls back", async () => {
  const db = await open();
  await saveEntry(db, { ...base, photos: ["a.jpg"], audio: null }, ["p1"]);
  await assert.rejects(
    saveEntry(db, { ...base, note: "changed", photos: ["x.jpg", "y.jpg"] }, ["p9", "p9"]), // duplicate photo id
  );
  const e = await getEntry(db, "e1");
  assert.equal(e?.note, "hi");
  assert.deepEqual(e?.photos, ["a.jpg"]);
});

test("latestEntry orders by date then created_at", async () => {
  const db = await open();
  assert.equal(await latestEntry(db), null);
  await saveEntry(db, { ...base, id: "a", date: "2026-01-05", photos: [] }, []);
  await saveEntry(db, { ...base, id: "b", date: "2026-01-09", photos: [] }, []);
  await saveEntry(db, { ...base, id: "c", date: "2026-01-09", photos: [] }, []);
  db.raw.prepare("UPDATE entry SET created_at = '2026-01-01' WHERE id = 'b'").run();
  db.raw.prepare("UPDATE entry SET created_at = '2026-01-02' WHERE id = 'c'").run();
  assert.equal((await latestEntry(db))?.id, "c");
});

test("mismatched photoIds throws before writing", async () => {
  const db = await open();
  await assert.rejects(saveEntry(db, { ...base, photos: ["a.jpg", "b.jpg"] }, ["p1"]));
  assert.equal(count(db, "entry"), 0);
});

const clip = (file_name: string) => ({ file_name, duration_ms: 3000 });

test("audio saved, loaded and removed with its file reported", async () => {
  const db = await open();
  let r = await saveEntry(db, { ...base, photos: [], audio: clip("a.m4a") }, [], "au1");
  assert.deepEqual(r, { photos: [], audio: [] });
  assert.deepEqual({ ...(await getEntry(db, "e1"))?.audio }, clip("a.m4a"));
  assert.deepEqual({ ...(await latestEntry(db))?.audio }, clip("a.m4a"));
  // same file kept: nothing removed, still one row
  r = await saveEntry(db, { ...base, note: "x", photos: [], audio: clip("a.m4a") }, [], "au2");
  assert.deepEqual(r.audio, []);
  assert.equal(count(db, "audio"), 1);
  // replaced
  r = await saveEntry(db, { ...base, photos: [], audio: clip("b.m4a") }, [], "au3");
  assert.deepEqual(r.audio, ["a.m4a"]);
  assert.deepEqual({ ...(await getEntry(db, "e1"))?.audio }, clip("b.m4a"));
  // removed
  r = await saveEntry(db, { ...base, photos: [], audio: null }, []);
  assert.deepEqual(r.audio, ["b.m4a"]);
  assert.equal((await getEntry(db, "e1"))?.audio, null);
  assert.equal(count(db, "audio"), 0);
});

test("deleteEntry returns the audio file and removes the row", async () => {
  const db = await open();
  await saveEntry(db, { ...base, photos: ["a.jpg"], audio: clip("a.m4a") }, ["p1"], "au1");
  assert.deepEqual(await deleteEntry(db, "e1"), { photos: ["a.jpg"], audio: ["a.m4a"] });
  assert.equal(count(db, "audio"), 0);
});

test("audio without audioId throws before writing", async () => {
  const db = await open();
  await assert.rejects(saveEntry(db, { ...base, photos: [], audio: clip("a.m4a") }, []));
  assert.equal(count(db, "entry"), 0);
});

test("monthSummary groups by date with first photo and audio flag", async () => {
  const db = await open();
  await saveEntry(db, { ...base, id: "a", date: "2026-03-05", photos: ["x.jpg", "y.jpg"] }, ["p1", "p2"]);
  db.raw.prepare("UPDATE entry SET created_at = '2026-03-05T10:00'").run();
  await saveEntry(db, { ...base, id: "b", date: "2026-03-05", photos: ["z.jpg"], audio: { file_name: "v.m4a", duration_ms: 5 } }, ["p3"], "a1");
  db.raw.prepare("UPDATE entry SET created_at = '2026-03-05T09:00' WHERE id = 'b'").run(); // b was inserted later but is older: proves ORDER BY created_at
  await saveEntry(db, { ...base, id: "c", date: "2026-03-09", photos: [] }, []);
  await saveEntry(db, { ...base, id: "d", date: "2026-04-01", photos: [] }, []);
  assert.deepEqual(await monthSummary(db, "2026-03-01", "2026-03-31"), [
    { date: "2026-03-05", count: 2, photo: "z.jpg", hasAudio: true },
    { date: "2026-03-09", count: 1, photo: null, hasAudio: false },
  ]);
});
