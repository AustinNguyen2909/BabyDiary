import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { addGrowth, chartPoints, defaultUnits, deleteGrowth, fromMetric, getGrowth, likelyTypo, listGrowth, metricOf, parseNum, toMetric, updateGrowth, type Growth } from "./growth.ts";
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
const g = (id: string, date: string, extra: Partial<Growth> = {}): Growth => ({ id, baby_id: "A", date, weight_g: 3500, length_mm: null, head_mm: null, note: null, ...extra });

test("CRUD, newest first, per baby, at least one value", async () => {
  const db = await open();
  await addGrowth(db, g("a", "2026-02-01"));
  await addGrowth(db, g("b", "2026-03-01", { weight_g: null, head_mm: 350 }));
  await addGrowth(db, g("c", "2026-03-01", { length_mm: 520 }));
  await addGrowth(db, g("x", "2026-03-01", { baby_id: "B" }));
  assert.deepEqual((await listGrowth(db, "A")).map((r) => r.id), ["c", "b", "a"]);
  await updateGrowth(db, g("a", "2026-04-01", { weight_g: 4000, note: "n" }));
  assert.deepEqual({ ...(await getGrowth(db, "a")) }, g("a", "2026-04-01", { weight_g: 4000, note: "n" }));
  assert.deepEqual((await listGrowth(db, "A")).map((r) => r.id), ["a", "c", "b"]);
  await deleteGrowth(db, "c");
  assert.equal((await listGrowth(db, "A")).length, 2);
  assert.equal((await listGrowth(db, "B")).length, 1);
  await assert.rejects(addGrowth(db, g("e", "2026-05-01", { weight_g: null })));
});

test("parseNum takes comma or dot and rejects the rest", () => {
  assert.equal(parseNum("3,5"), 3.5);
  assert.equal(parseNum(" 7.25 "), 7.25);
  for (const s of ["", "0", "abc", "-3", "3.", "1,2,3", "3 kg"]) assert.equal(parseNum(s), null, s);
});

test("unit conversion rounds to whole g and mm", () => {
  assert.equal(toMetric("weight", "metric", 3.5), 3500);
  assert.equal(toMetric("weight", "imperial", 7.7), 3493); // 7.7 lb
  assert.equal(toMetric("length", "metric", 52.3), 523);
  assert.equal(toMetric("length", "imperial", 20.5), 521);
  assert.equal(toMetric("head", "imperial", 14), 356);
  assert.equal(fromMetric("weight", "metric", 3493), 3.49);
  assert.equal(fromMetric("weight", "imperial", 3500), 7.72);
  assert.equal(fromMetric("length", "metric", 523), 52.3);
  assert.equal(fromMetric("length", "imperial", 521), 20.5);
});

test("likelyTypo flags only clearly implausible values", () => {
  assert.equal(likelyTypo("weight", 6500), false);
  assert.equal(likelyTypo("weight", 65000), true);
  assert.equal(likelyTypo("weight", 299), true);
  assert.equal(likelyTypo("weight", 300), false);
  assert.equal(likelyTypo("weight", 40000), false);
  assert.equal(likelyTypo("length", 650), false);
  assert.equal(likelyTypo("length", 65), true); // 6.5 cm
  assert.equal(likelyTypo("length", 1501), true);
  assert.equal(likelyTypo("head", 350), false);
  assert.equal(likelyTypo("head", 35), true);
  assert.equal(likelyTypo("head", 701), true);
});

test("defaultUnits: imperial only for US", () => {
  assert.equal(defaultUnits("US"), "imperial");
  assert.equal(defaultUnits("VN"), "metric");
  assert.equal(defaultUnits(null), "metric");
});

test("chartPoints: 0, 1 and many points", () => {
  assert.deepEqual(chartPoints([], "weight", "metric", 100, 50, 10).points, []);
  assert.deepEqual(chartPoints([g("a", "2026-02-01", { weight_g: null })], "weight", "metric", 100, 50, 10).points, []);
  const one = chartPoints([g("a", "2026-02-01")], "weight", "metric", 100, 50, 10).points;
  assert.deepEqual(one.map((p) => [p.x, p.y, p.value]), [[50, 25, 3.5]]);
  const { points, min, max } = chartPoints([g("b", "2026-03-01", { weight_g: 5000 }), g("a", "2026-02-01"), g("c", "2026-03-31", { weight_g: 4500 })], "weight", "metric", 100, 50, 10);
  assert.deepEqual([min, max], [3.5, 5]);
  assert.deepEqual(points.map((p) => p.date), ["2026-02-01", "2026-03-01", "2026-03-31"]); // sorted by date
  assert.deepEqual(points.map((p) => [p.x, p.y]), [[10, 40], [10 + (28 / 58) * 80, 10], [90, 10 + (1 - 1 / 1.5) * 30]]);
});

test("metricOf never returns 0", () => {
  assert.equal(metricOf("length", "metric", "0.01"), null); // rounds to 0 mm
  assert.equal(metricOf("weight", "imperial", "0.001"), null); // rounds to 0 g
  assert.equal(metricOf("weight", "metric", "0,0004"), null);
  assert.equal(metricOf("weight", "metric", "abc"), null);
  assert.equal(metricOf("weight", "metric", "3,5"), 3500);
  assert.equal(metricOf("head", "metric", "0.05"), 1); // 1 mm is positive, left to the typo check
});

test("chartPoints spreads same-day points by order", () => {
  const rows = [g("b", "2026-02-01", { weight_g: 4000 }), g("a", "2026-02-01")]; // newest added first
  const { points } = chartPoints(rows, "weight", "metric", 100, 50, 10);
  assert.deepEqual(points.map((p) => [p.x, p.value]), [[10, 3.5], [90, 4]]);
});
