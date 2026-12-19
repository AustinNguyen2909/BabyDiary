import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { addFood, deleteFood, getFood, listFood, updateFood, type Food } from "./food.ts";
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
  };
  await migrateDb(db);
  raw.exec("INSERT INTO baby VALUES ('A','Mia','2026-01-01',NULL,'US',1),('B','Leo','2026-01-01',NULL,'US',1)");
  return db;
}
const f = (id: string, first_date: string, extra: Partial<Food> = {}): Food => ({ id, baby_id: "A", name: id, first_date, reaction: false, note: null, ...extra });

test("add, update, delete, oldest first with ties by insertion, filter, per baby", async () => {
  const db = await open();
  await addFood(db, f("z", "2026-07-02"));
  await addFood(db, f("a", "2026-07-02", { reaction: true, note: "rash" }));
  await addFood(db, f("m", "2026-06-30"));
  await addFood(db, f("x", "2026-06-01", { baby_id: "B" }));
  assert.deepEqual((await listFood(db, "A")).map((i) => i.id), ["m", "z", "a"]);
  assert.deepEqual(await listFood(db, "A", true), [f("a", "2026-07-02", { reaction: true, note: "rash" })]);
  await updateFood(db, f("m", "2026-08-01", { name: "Pear", reaction: true }));
  assert.deepEqual((await getFood(db, "m"))!, f("m", "2026-08-01", { name: "Pear", reaction: true }));
  assert.deepEqual((await listFood(db, "A")).map((i) => i.id), ["z", "a", "m"]);
  await deleteFood(db, "z");
  assert.equal((await listFood(db, "A")).length, 2);
  assert.equal((await listFood(db, "B")).length, 1);
  assert.equal(await getFood(db, "nope"), null);
});
