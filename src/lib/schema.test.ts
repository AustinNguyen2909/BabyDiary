import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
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
  for (const t of ["baby", "entry", "photo", "audio", "vaccine_record"])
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
    INSERT INTO entry VALUES ('e1','2026-01-01','diary',NULL,NULL,'x');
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
