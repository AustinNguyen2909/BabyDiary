import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { monthSummary } from "./db.ts";
import { MIGRATIONS, migrateDb } from "./schema.ts";

function open() {
  const raw = new DatabaseSync(":memory:");
  const db = {
    raw,
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async getFirstAsync<T>(sql: string) {
      return (raw.prepare(sql).get() as T | undefined) ?? null;
    },
  };
  return db;
}
const version = (db: ReturnType<typeof open>) =>
  (db.raw.prepare("PRAGMA user_version").get() as { user_version: number })
    .user_version;
const count = (db: ReturnType<typeof open>, t: string) =>
  (db.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c;

test("fresh db migrates to latest with all tables", async () => {
  const db = open();
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  const names = (
    db.raw
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[]
  ).map((r) => r.name);
  for (const t of ["baby", "entry", "photo", "audio", "vaccine_record", "health_log", "food", "growth", "outbox"])
    assert.ok(names.includes(t), t);
});

test("running twice is a no-op", async () => {
  const db = open();
  await migrateDb(db);
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
});

async function seeded() {
  const db = open();
  await migrateDb(db);
  db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e1','2026-01-01','diary',NULL,NULL,'x','b1');
    INSERT INTO photo VALUES ('p1','e1','a.jpg',0);
    INSERT INTO audio VALUES ('a1','e1','a.m4a',1000);
  `);
  return db;
}

test("deleting entry cascades to photo and audio", async () => {
  const db = await seeded();
  db.raw.exec("DELETE FROM entry WHERE id='e1'");
  assert.equal(count(db, "photo"), 0);
  assert.equal(count(db, "audio"), 0);
});

test("second audio for the same entry fails", async () => {
  const db = await seeded();
  assert.throws(() =>
    db.raw.exec("INSERT INTO audio VALUES ('a2','e1','b.m4a',5)"),
  );
});

// ---- v1 -> v2 ----
type Row = Record<string, unknown>;
const all = (db: ReturnType<typeof open>, sql: string) => db.raw.prepare(sql).all().map((r) => ({ ...r }) as Row);
const without = (rows: Row[], ...cols: string[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !cols.includes(k))));

function v1() {
  const db = open();
  db.raw.exec(MIGRATIONS[0]);
  db.raw.exec("PRAGMA user_version = 1");
  return db;
}

function fillV1(db: ReturnType<typeof open>) {
  db.raw.exec(`
    INSERT INTO baby VALUES (1,'Mia','2025-12-01','2026-01-05','US',0);
    INSERT INTO entry VALUES ('e1','2026-01-02','diary','first',NULL,'t1');
    INSERT INTO entry VALUES ('e2','2026-01-03','milestone','smile','first_smile','t2');
    INSERT INTO entry VALUES ('e3','2026-01-04','vaccine','A, B','','t3');
    INSERT INTO entry VALUES ('e4','2026-01-05','health',NULL,NULL,'t4');
    INSERT INTO photo VALUES ('p1','e1','a.jpg',0),('p2','e1','b.jpg',1),('p3','e2','c.jpg',0);
    INSERT INTO audio VALUES ('a1','e2','v.m4a',1500),('a2','e4','w.m4a',20);
    INSERT INTO vaccine_record VALUES ('hepb-1','2026-01-04','e3','ouch'),('dtp-1','2026-01-04','e3',NULL),('manual','2026-01-02',NULL,NULL);`);
}

const TABLES = ["baby", "entry", "photo", "audio", "vaccine_record"];
const dump = (db: ReturnType<typeof open>) => Object.fromEntries(TABLES.map((t) => [t, all(db, `SELECT * FROM ${t} ORDER BY 1, 2`)]));

test("a filled v1 database keeps every row and gets the baby's new text id", async () => {
  const db = v1();
  fillV1(db);
  const before = dump(db);
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  const after = dump(db);
  const [baby] = after.baby;
  assert.match(String(baby.id), /^[0-9a-f]{32}$/);
  assert.deepEqual(without(after.baby, "id"), without(before.baby, "id"));
  assert.deepEqual(without(after.entry, "baby_id"), before.entry);
  assert.deepEqual(after.photo, before.photo);
  assert.deepEqual(after.audio, before.audio);
  assert.deepEqual(without(after.vaccine_record, "baby_id").sort((a, b) => String(a.schedule_item_id).localeCompare(String(b.schedule_item_id))), [...before.vaccine_record].sort((a, b) => String(a.schedule_item_id).localeCompare(String(b.schedule_item_id))));
  assert.ok(after.entry.every((e) => e.baby_id === baby.id));
  assert.ok(after.vaccine_record.every((v) => v.baby_id === baby.id));
  assert.equal(after.vaccine_record.filter((v) => v.entry_id === null).length, 1);
  assert.deepEqual(all(db, "PRAGMA foreign_key_check"), []);
  // the new index exists, the old one is gone, and cascades still work
  const idx = all(db, "SELECT name FROM sqlite_master WHERE type='index'").map((r) => r.name);
  assert.ok(idx.includes("entry_baby_date") && !idx.includes("entry_date"));
  db.raw.exec("DELETE FROM entry WHERE id='e1'");
  assert.equal(count(db, "photo"), 1);
});

test("an empty v1 database migrates cleanly", async () => {
  const db = v1();
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  for (const t of TABLES) assert.equal(count(db, t), 0);
  db.raw.exec("INSERT INTO baby VALUES ('x','K','2026-01-01',NULL,'US',1)");
});

test("a failing migration 2 leaves the v1 data and version", async () => {
  const db = v1();
  fillV1(db);
  const before = dump(db);
  // fails after the last statement, just before COMMIT
  const broken = { raw: db.raw, getFirstAsync: db.getFirstAsync, execAsync: (sql: string) => db.execAsync(sql.includes("user_version = 2") ? sql.replace("COMMIT;", "SELECT boom_no_such_function();") : sql) };
  await assert.rejects(migrateDb(broken));
  assert.equal(version(db), 1);
  assert.deepEqual(dump(db), before);
});

// ---- v2 -> v3 ----
test("a filled v2 database keeps its data and gains an empty health_log", async () => {
  const db = open();
  db.raw.exec(MIGRATIONS[0]);
  db.raw.exec(MIGRATIONS[1]);
  db.raw.exec("PRAGMA user_version = 2");
  db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e1','2026-01-02','diary','x',NULL,'t','b1');
    INSERT INTO photo VALUES ('p1','e1','a.jpg',0);
    INSERT INTO vaccine_record VALUES ('b1','hepb-1','2026-01-04',NULL,NULL);`);
  const before = dump(db);
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  assert.deepEqual(dump(db), before);
  assert.equal(count(db, "health_log"), 0);
  db.raw.exec("INSERT INTO health_log VALUES ('h1','b1','2026-01-02T10:00','temperature',37.5,NULL,NULL)");
  assert.ok(all(db, "SELECT name FROM sqlite_master WHERE type='index'").some((r) => r.name === "health_log_baby_at"));
  db.raw.exec("DELETE FROM baby WHERE id='b1'");
  assert.equal(count(db, "health_log"), 0);
});

// ---- v3 -> v4 ----
test("a filled v3 database keeps its data and gains an empty food table", async () => {
  const db = open();
  for (let i = 0; i < 3; i++) db.raw.exec(MIGRATIONS[i]);
  db.raw.exec("PRAGMA user_version = 3");
  db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e1','2026-01-02','diary','x',NULL,'t','b1');
    INSERT INTO health_log VALUES ('h1','b1','2026-01-02T10:00','symptom',NULL,'cough',NULL);`);
  const before = [...TABLES, "health_log"].map((t) => all(db, `SELECT * FROM ${t} ORDER BY 1, 2`));
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  assert.deepEqual([...TABLES, "health_log"].map((t) => all(db, `SELECT * FROM ${t} ORDER BY 1, 2`)), before);
  assert.equal(count(db, "food"), 0);
  db.raw.exec("INSERT INTO food VALUES ('f1','b1','Pear','2026-07-01',0,NULL)");
  assert.ok(all(db, "SELECT name FROM sqlite_master WHERE type='index'").some((r) => r.name === "food_baby_date"));
  db.raw.exec("DELETE FROM baby WHERE id='b1'");
  assert.equal(count(db, "food"), 0);
});

// ---- v4 -> v5 ----
test("a filled v4 database keeps its data and gains an empty growth table", async () => {
  const db = open();
  for (let i = 0; i < 4; i++) db.raw.exec(MIGRATIONS[i]);
  db.raw.exec("PRAGMA user_version = 4");
  db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO food VALUES ('f1','b1','Pear','2026-07-01',0,NULL);
    INSERT INTO health_log VALUES ('h1','b1','2026-01-02T10:00','symptom',NULL,'cough',NULL);`);
  const tables = [...TABLES, "health_log", "food"];
  const before = tables.map((t) => all(db, `SELECT * FROM ${t} ORDER BY 1, 2`));
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  assert.deepEqual(tables.map((t) => all(db, `SELECT * FROM ${t} ORDER BY 1, 2`)), before);
  assert.equal(count(db, "growth"), 0);
  assert.throws(() => db.raw.exec("INSERT INTO growth VALUES ('g0','b1','2026-02-01',NULL,NULL,NULL,NULL)")); // needs a value
  db.raw.exec("INSERT INTO growth VALUES ('g1','b1','2026-02-01',3500,NULL,NULL,NULL)");
  assert.ok(all(db, "SELECT name FROM sqlite_master WHERE type='index'").some((r) => r.name === "growth_baby_date"));
  db.raw.exec("DELETE FROM baby WHERE id='b1'");
  assert.equal(count(db, "growth"), 0);
});

// ---- v5 -> v6 ----
test("a filled v5 database keeps its data and gains an outbox with a status check", async () => {
  const db = open();
  for (let i = 0; i < 5; i++) db.raw.exec(MIGRATIONS[i]);
  db.raw.exec("PRAGMA user_version = 5");
  db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO growth VALUES ('g1','b1','2026-02-01',3500,NULL,NULL,NULL);`);
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  assert.equal(count(db, "growth"), 1);
  assert.equal(count(db, "outbox"), 0);
  db.raw.exec("INSERT INTO outbox (payload, next_attempt_at, created_at) VALUES ('{}', 0, 0)");
  assert.throws(() => db.raw.exec("INSERT INTO outbox (payload, status, next_attempt_at, created_at) VALUES ('{}', 'bogus', 0, 0)"));
});

// ---- v6 -> v7 ----
test("a filled v6 database keeps its photos and the calendar finds them by index", async () => {
  const db = open();
  for (let i = 0; i < 6; i++) db.raw.exec(MIGRATIONS[i]);
  db.raw.exec("PRAGMA user_version = 6");
  db.raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry (id, baby_id, date, category, created_at) VALUES ('e1','b1','2026-01-02','diary','x');
    INSERT INTO photo VALUES ('p1','e1','a.jpg',0), ('p2','e1','b.jpg',1);`);
  const before = all(db, "SELECT * FROM photo ORDER BY id");
  await migrateDb(db);
  assert.equal(version(db), MIGRATIONS.length);
  assert.deepEqual(all(db, "SELECT * FROM photo ORDER BY id"), before);
  let plan = "";
  await monthSummary({ getAllAsync: async (sql: string, ...p: string[]) => { plan = db.raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...p).map((r) => r.detail).join("\n"); return []; } } as unknown as Parameters<typeof monthSummary>[0], "b1", "2026-01-01", "2026-12-31", "photos");
  assert.equal(plan.match(/SEARCH p USING .*INDEX photo_entry/g)?.length, 2, plan);
  assert.doesNotMatch(plan, /SCAN p\b/);
});
