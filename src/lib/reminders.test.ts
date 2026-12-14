import assert from "node:assert/strict";
import { test } from "node:test";
import { translate } from "../i18n/index.ts";
import { reminderPlan } from "./reminders.ts";
import type { VaccineItem } from "./vaccines.ts";

const it = (id: string, ageWeeks: number): VaccineItem => ({ id, name: id, ageWeeks, windowWeeks: 0 });
const now = new Date(2026, 0, 1, 8, 0); // local
const en: Parameters<typeof reminderPlan>[5] = (k, p) => translate("en", k, p);

test("two triggers per date at 09:00 local", () => {
  const p = reminderPlan("Rio", "2026-01-01", [it("a", 4)], new Set(), now, en); // due 2026-01-29
  assert.equal(p.length, 2);
  assert.deepEqual(p.map((r) => r.date.getTime()), [new Date(2026, 0, 22, 9).getTime(), new Date(2026, 0, 28, 9).getTime()]);
  assert.equal(p[0].body, "Rio's vaccines are coming up next week: a");
  assert.equal(p[1].body, "Rio's vaccines are tomorrow: a");
  assert.equal(p[0].title, "Vaccines coming up");
});

test("past triggers dropped", () => {
  const p = reminderPlan("Rio", "2025-12-29", [it("a", 1)], new Set(), now, en); // due 2026-01-05 (4 days): only 1-day reminder
  assert.equal(p.length, 1);
  assert.match(p[0].body, /tomorrow/);
  assert.equal(reminderPlan("Rio", "2025-12-29", [it("a", 1)], new Set(["a"]), now, en).length, 0);
});

test("capped at 20", () => {
  const items = Array.from({ length: 15 }, (_, i) => it(`v${i}`, i + 2));
  assert.equal(reminderPlan("Rio", "2026-01-01", items, new Set(), now, en).length, 20);
});
