import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, conceptionDate, earliestEntryDate, isBirthday, monthGrid, monthHeight, monthRange, vaccineDays } from "./calendar.ts";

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

const ym = (r: { year: number; month: number }) => `${r.year}-${r.month}`;

test("monthRange: 10 months before the birth month to next month, across years, born on the 31st", () => {
  const r = monthRange("2026-03-31", "2026-12-15").map(ym);
  assert.equal(r[0], "2025-5");
  assert.equal(r.at(-1), "2027-1");
  assert.equal(r.length, 21);
  assert.equal(monthRange("2026-12-31", "2026-12-31").length, 12);
});

test("earliestEntryDate is 10 months before birth, clamped to the month's end", () => {
  assert.equal(earliestEntryDate("2026-03-15"), "2025-05-15");
  assert.equal(earliestEntryDate("2026-12-31"), "2026-02-28");
  assert.equal(earliestEntryDate("2024-12-29"), "2024-02-29");
});

test("birthdays: birth date and yearly, 29 February on the 28th in other years", () => {
  assert.ok(isBirthday("2024-02-29", "2024-02-29"));
  assert.ok(isBirthday("2024-02-29", "2025-02-28"));
  assert.ok(isBirthday("2024-02-29", "2028-02-29"));
  assert.ok(!isBirthday("2024-02-29", "2028-02-28"));
  assert.ok(!isBirthday("2024-02-29", "2023-02-28"));
  assert.ok(!isBirthday("2026-03-05", "2026-04-05"));
});

test("conception is 266 days before the due date, else before birth", () => {
  assert.equal(conceptionDate("2026-10-01", "2026-10-08"), "2026-01-15");
  assert.equal(conceptionDate("2026-10-08", null), "2026-01-15");
});

test("vaccineDays: today counts, yesterday, logged doses and the month after next don't", () => {
  const item = (id: string, ageWeeks: number) => ({ id, name: id, ageWeeks, windowWeeks: 1 });
  const items = [item("past", 0), item("today", 1), item("done", 2), item("soon", 3), item("far", 20)];
  const days = vaccineDays("2026-03-01", items, new Set(["done"]), "2026-03-08");
  assert.deepEqual([...days].map(([d, its]) => [d, its.map((i) => i.id)]), [["2026-03-08", ["today"]], ["2026-03-22", ["soon"]]]);
});

test("month block height for 4, 5 and 6 week months", () => {
  for (const [y, m, weeks] of [[2027, 2, 4], [2026, 2, 5], [2026, 3, 6]]) {
    assert.equal(monthGrid(y, m).length, weeks);
    assert.equal(monthHeight(weeks, 45, 1), 44 + weeks * 45);
  }
  assert.equal(monthHeight(4, 45, 1.15), 51 + 180);
});
