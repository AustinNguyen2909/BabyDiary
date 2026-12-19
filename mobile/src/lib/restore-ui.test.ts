import assert from "node:assert/strict";
import { test } from "node:test";
import { exportDay, missingDays } from "./restore-ui.ts";

test("missingDays: unique, sorted, capped at 5", () => {
  const m = ["2026-03-02", "2026-01-01", "2026-03-02"].map((date) => ({ date }));
  assert.deepEqual(missingDays(m), { days: ["2026-01-01", "2026-03-02"], more: false });
  const many = ["01", "02", "03", "04", "05", "06"].map((d) => ({ date: `2026-02-${d}` }));
  const r = missingDays(many);
  assert.equal(r.days.length, 5);
  assert.equal(r.more, true);
  assert.deepEqual(missingDays([]), { days: [], more: false });
});

test("exportDay never throws on bad input", () => {
  assert.equal(exportDay(null), null);
  assert.equal(exportDay(""), null);
  assert.equal(exportDay("not a date"), null);
  assert.match(exportDay("2026-12-16T10:00:00.000Z")!, /^\d{4}-\d{2}-\d{2}$/);
});
