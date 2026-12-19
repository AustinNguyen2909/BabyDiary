import assert from "node:assert/strict";
import { test } from "node:test";
import { monthBirthday, onThisDayDates, pickMemory } from "./memories.ts";

test("onThisDayDates looks back 1, 3, 6 months then yearly, not before birth", () => {
  assert.deepEqual(onThisDayDates("2026-08-15", "2020-01-01").map((d) => d.months), [1, 3, 6, 12, 24, 36, 48, 60, 72]);
  assert.deepEqual(onThisDayDates("2026-08-15", "2026-02-15"), [{ date: "2026-07-15", months: 1 }, { date: "2026-05-15", months: 3 }, { date: "2026-02-15", months: 6 }]);
  assert.deepEqual(onThisDayDates("2026-08-15", "2026-08-15"), []);
});

test("a clamped look-back date is skipped", () => {
  assert.deepEqual(onThisDayDates("2026-03-30", "2020-01-01").filter((d) => d.months === 1), []);
  assert.deepEqual(onThisDayDates("2026-03-28", "2020-01-01")[0], { date: "2026-02-28", months: 1 });
  assert.equal(onThisDayDates("2028-02-29", "2020-01-01").some((d) => d.months === 12), false); // Feb 28 2027
  assert.equal(onThisDayDates("2028-02-29", "2020-01-01").some((d) => d.months === 48), true);
});

test("pickMemory prefers the oldest with a photo", () => {
  assert.equal(pickMemory([]), null);
  const m = (date: string, photo: string | null) => ({ date, photo });
  assert.deepEqual(pickMemory([m("2026-05-01", null), m("2025-05-01", null)]), m("2025-05-01", null));
  assert.deepEqual(pickMemory([m("2025-05-01", null), m("2026-05-01", "a"), m("2026-02-01", "b")]), m("2026-02-01", "b"));
});

test("monthBirthday: monthly to 24, then yearly", () => {
  assert.equal(monthBirthday("2026-01-10", "2026-06-10"), 5);
  assert.equal(monthBirthday("2026-01-10", "2026-06-11"), null);
  assert.equal(monthBirthday("2026-01-10", "2028-01-10"), 24);
  assert.equal(monthBirthday("2026-01-10", "2028-02-10"), null);
  assert.equal(monthBirthday("2026-01-10", "2029-01-10"), 36);
  assert.equal(monthBirthday("2026-01-10", "2026-01-10"), null);
});

test("monthBirthday for births on the 29th to 31st", () => {
  assert.equal(monthBirthday("2025-01-31", "2025-02-28"), 1);
  assert.equal(monthBirthday("2027-01-31", "2027-02-28"), 1);
  assert.equal(monthBirthday("2028-01-31", "2028-02-29"), 1);
  assert.equal(monthBirthday("2028-01-31", "2028-02-28"), null);
  assert.equal(monthBirthday("2028-01-31", "2028-04-30"), 3);
  assert.equal(monthBirthday("2028-02-29", "2029-02-28"), 12);
  assert.equal(monthBirthday("2028-02-29", "2032-02-29"), 48);
  assert.equal(monthBirthday("2028-02-29", "2029-03-01"), null);
});
