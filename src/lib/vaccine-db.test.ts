import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { getDoneVaccineIds, logVaccinesDone } from "./db.ts";
import { migrateDb } from "./schema.ts";

async function open() {
  const raw = new DatabaseSync(":memory:");
  const db = {
    raw,
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async getFirstAsync<T>(sql: string, ...p: (string | null)[]) {
      return (raw.prepare(sql).get(...p) as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, ...p: (string | null)[]) {
      return raw.prepare(sql).all(...p) as T[];
    },
    async runAsync(sql: string, ...p: (string | null)[]) {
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

const items = [{ id: "a", name: "A" }, { id: "b", name: "B" }];

test("writes one entry and one record per item", async () => {
  const db = await open();
  await logVaccinesDone(db, "b1", items, "2026-01-02", "ouch", "e1");
  const e = db.raw.prepare("SELECT * FROM entry").get() as Record<string, string>;
  assert.equal(e.category, "vaccine");
  assert.equal(e.note, "A, B\nouch");
  assert.equal(count(db, "vaccine_record"), 2);
  assert.deepEqual([...(await getDoneVaccineIds(db, "b1"))].sort(), ["a", "b"]);
});

test("re-logging replaces the record", async () => {
  const db = await open();
  await logVaccinesDone(db, "b1", items, "2026-01-02", null, "e1");
  await logVaccinesDone(db, "b1", items.slice(0, 1), "2026-01-03", null, "e2");
  assert.equal(count(db, "vaccine_record"), 2);
  const r = db.raw.prepare("SELECT * FROM vaccine_record WHERE schedule_item_id='a'").get() as Record<string, string>;
  assert.equal(r.done_date, "2026-01-03");
  assert.equal(r.entry_id, "e2");
});

test("failure rolls back entry and records", async () => {
  const db = await open();
  await logVaccinesDone(db, "b1", items, "2026-01-02", null, "e1");
  // same entry id again: entry insert fails, nothing else changes
  await assert.rejects(logVaccinesDone(db, "b1", [{ id: "c", name: "C" }], "2026-01-03", null, "e1"));
  assert.equal(count(db, "entry"), 1);
  assert.equal(count(db, "vaccine_record"), 2);
  // failure mid-way: the entry and first record are inserted, the second record throws
  const bad = [{ id: "c", name: "C" }, { id: undefined as unknown as string, name: "D" }];
  await assert.rejects(logVaccinesDone(db, "b1", bad, "2026-01-03", null, "e3"));
  assert.equal(count(db, "entry"), 1);
  assert.equal(count(db, "vaccine_record"), 2);
});
