import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { addHealth, atOf, countHealthDay, dateOfAt, deleteHealth, groupByDay, listHealth, listHealthDay, parseTemp, plausibleTemp, updateHealth, type HealthItem } from "./health.ts";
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
const h = (id: string, at: string, extra: Partial<HealthItem> = {}): HealthItem => ({ id, baby_id: "A", at, kind: "symptom", temp_c: null, text: id, note: null, ...extra });

test("parseTemp accepts comma and dot, rejects the rest", () => {
  assert.equal(parseTemp("37,5"), 37.5);
  assert.equal(parseTemp(" 38.2 "), 38.2);
  assert.equal(parseTemp("37"), 37);
  for (const s of ["", "abc", "37.", "3,7,5", "-37", "37 C"]) assert.equal(parseTemp(s), null, s);
  assert.equal(plausibleTemp(29.9), false);
  assert.equal(plausibleTemp(30), true);
  assert.equal(plausibleTemp(45), true);
  assert.equal(plausibleTemp(45.1), false);
  assert.equal(plausibleTemp(375), false); // missing decimal separator
});

test("atOf and dateOfAt round trip in local time", () => {
  const d = new Date(2026, 11, 8, 4, 5);
  assert.equal(atOf(d), "2026-12-08T04:05");
  assert.equal(dateOfAt("2026-12-08T04:05").getTime(), d.getTime());
});

test("add, update, delete, list newest first, per day, per baby", async () => {
  const db = await open();
  await addHealth(db, h("a", "2026-03-01T09:00"));
  await addHealth(db, h("b", "2026-03-01T23:59", { kind: "temperature", temp_c: 37.5, text: null }));
  await addHealth(db, h("c", "2026-03-02T00:00"));
  await addHealth(db, h("x", "2026-03-01T10:00", { baby_id: "B" }));
  assert.deepEqual((await listHealth(db, "A")).map((i) => i.id), ["c", "b", "a"]);
  assert.deepEqual((await listHealthDay(db, "A", "2026-03-01")).map((i) => i.id), ["b", "a"]);
  assert.equal(await countHealthDay(db, "A", "2026-03-01"), 2);
  assert.equal(await countHealthDay(db, "A", "2026-03-05"), 0);
  await updateHealth(db, h("a", "2026-03-03T08:00", { text: "edited", note: "n" }));
  assert.deepEqual((await listHealth(db, "A")).map((i) => [i.id, i.text, i.note]), [["a", "edited", "n"], ["c", "c", null], ["b", null, null]]);
  await deleteHealth(db, "c");
  assert.equal((await listHealth(db, "A")).length, 2);
  assert.equal((await listHealth(db, "B")).length, 1);
});

test("groupByDay keeps order", () => {
  const g = groupByDay([h("c", "2026-03-02T00:00"), h("b", "2026-03-01T23:59"), h("a", "2026-03-01T09:00")]);
  assert.deepEqual(g.map((x) => [x.date, x.items.map((i) => i.id)]), [["2026-03-02", ["c"]], ["2026-03-01", ["b", "a"]]]);
});
