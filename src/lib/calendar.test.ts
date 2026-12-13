import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, monthGrid } from "./calendar.ts";

test("month starting on Sunday has 6 leading nulls", () => {
  const g = monthGrid(2026, 2); // Feb 1 2026 is a Sunday
  assert.equal(g[0].filter((c) => c === null).length, 6);
  assert.equal(g[0][6], "2026-02-01");
  assert.equal(g.length, 5);
});

test("month starting on Monday, 28 days, has no padding", () => {
  const g = monthGrid(2027, 2); // Feb 1 2027 is a Monday
  assert.equal(g.length, 4);
  assert.ok(g.flat().every((c) => c !== null));
});

test("leap February, 7 cells per week, last day present", () => {
  const g = monthGrid(2024, 2);
  assert.ok(g.every((w) => w.length === 7));
  assert.equal(g.flat().filter(Boolean).length, 29);
  assert.ok(g.flat().includes("2024-02-29"));
});

test("addMonths wraps years both ways", () => {
  assert.deepEqual(addMonths(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(addMonths(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(addMonths(2026, 5, 0), { year: 2026, month: 5 });
  assert.deepEqual(addMonths(2026, 3, -15), { year: 2024, month: 12 });
});
