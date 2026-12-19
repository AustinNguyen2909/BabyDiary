import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { loadSummary, periodOf } from "./doctor-summary.ts";
import { migrateDb } from "./schema.ts";

test("periodOf is inclusive of today and N days", () => {
  assert.deepEqual(periodOf("2026-12-18", 7), { from: "2026-12-12", to: "2026-12-18" });
  assert.deepEqual(periodOf("2026-12-18", 1), { from: "2026-12-18", to: "2026-12-18" });
  assert.deepEqual(periodOf("2026-03-02", 30), { from: "2026-02-01", to: "2026-03-02" }); // month boundary
  assert.deepEqual(periodOf("2026-01-05", 7), { from: "2025-12-30", to: "2026-01-05" }); // year boundary
});

async function open() {
  const raw = new DatabaseSync(":memory:");
  const db = {
    raw,
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string) { return (raw.prepare(sql).get() as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).all(...p).map((r) => ({ ...r })) as T[]; },
  };
  await migrateDb(db);
  raw.exec("INSERT INTO baby VALUES ('A','Mia','2026-01-01',NULL,'US',1),('B','Leo','2026-01-01',NULL,'US',1)");
  return db;
}

test("loadSummary: boundaries, baby, reaction filter, order", async () => {
  const db = await open();
  const { from, to } = periodOf("2026-12-18", 7); // 12-12 .. 12-18
  db.raw.exec(`
    INSERT INTO health_log VALUES
      ('h0','A','2026-12-11T23:59','symptom',NULL,'before',NULL),
      ('h1','A','2026-12-12T00:00','symptom',NULL,'first minute',NULL),
      ('h3','A','2026-12-18T23:59','temperature',37.5,NULL,'last minute'),
      ('h2','A','2026-12-15T10:00','medicine',NULL,'drops',NULL),
      ('h4','A','2026-12-19T00:00','symptom',NULL,'after',NULL),
      ('hb','B','2026-12-15T10:00','symptom',NULL,'other baby',NULL);
    INSERT INTO growth VALUES ('g0','A','2026-12-11',3000,NULL,NULL,NULL),('g1','A','2026-12-12',3500,NULL,NULL,NULL),('g2','A','2026-12-18',NULL,520,NULL,'n'),('g3','A','2026-12-19',3600,NULL,NULL,NULL);
    INSERT INTO food VALUES ('f0','A','Rice','2026-12-14',0,NULL),('f1','A','Pear','2026-12-14',1,'rash'),('f2','A','Egg','2026-12-11',1,NULL),('f3','B','Pea','2026-12-14',1,NULL);
    INSERT INTO vaccine_record VALUES ('A','hepb-1','2026-12-12',NULL,NULL),('A','dtp-1','2026-12-11',NULL,NULL),('B','hepb-1','2026-12-12',NULL,NULL);`);
  const s = await loadSummary(db, "A", from, to);
  assert.deepEqual(s.health.map((h) => h.id), ["h1", "h2", "h3"]);
  assert.deepEqual(s.growth.map((g) => g.id), ["g1", "g2"]);
  assert.deepEqual(s.foods.map((f) => [f.id, f.reaction]), [["f1", true]]);
  assert.deepEqual(s.vaccines.map((v) => v.schedule_item_id), ["hepb-1"]);
  const none = await loadSummary(db, "A", "2026-01-02", "2026-01-08");
  assert.deepEqual([none.health, none.growth, none.foods, none.vaccines], [[], [], [], []]);
});
