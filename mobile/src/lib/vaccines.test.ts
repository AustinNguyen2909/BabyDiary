import assert from "node:assert/strict";
import { test } from "node:test";
import au from "../content/vaccines/AU_NIP.json" with { type: "json" };
import uk from "../content/vaccines/UK_NHS.json" with { type: "json" };
import us from "../content/vaccines/US_CDC.json" with { type: "json" };
import vn from "../content/vaccines/VN_MOH.json" with { type: "json" };
import { bannerGroup, dueDate, scheduleFor, upcomingReminderDates, type VaccineItem } from "./vaccines.ts";

const files = { US: [us, "us-"], VN: [vn, "vn-"], GB: [uk, "uk-"], AU: [au, "au-"] } as const;

test("schedule file sanity", () => {
  for (const [, [f, prefix]] of Object.entries(files)) {
    assert.equal(new Set(f.items.map((i) => i.id)).size, f.items.length);
    assert.match(f.source, /^https:\/\//);
    f.items.forEach((i, n) => {
      assert.ok(i.id.startsWith(prefix));
      assert.ok(i.ageWeeks >= 0 && i.ageWeeks <= 104);
      assert.ok(i.windowWeeks >= 0);
      if (n) assert.ok(i.ageWeeks >= f.items[n - 1].ageWeeks, i.id);
    });
  }
});

test("scheduleFor", () => {
  for (const [c, [f]] of Object.entries(files)) assert.equal(scheduleFor(c)?.items, f.items);
  for (const c of ["WHO", "Other", "", "FR", "toString", "constructor"]) assert.equal(scheduleFor(c), null);
});

const it = (id: string, ageWeeks: number): VaccineItem => ({ id, name: id, ageWeeks, windowWeeks: 0 });

test("dueDate across month end and leap year", () => {
  assert.equal(dueDate("2026-01-25", it("a", 1)), "2026-02-01");
  assert.equal(dueDate("2027-12-31", it("a", 9)), "2028-03-03");
  assert.equal(dueDate("2028-02-22", it("a", 1)), "2028-02-29");
  assert.equal(dueDate("2025-02-22", it("a", 1)), "2025-03-01");
});

const birth = "2026-01-01";
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);

test("bannerGroup", () => {
  const items = [it("a", 4), it("b", 4), it("c", 8)]; // due day 28, 28, 56
  assert.equal(bannerGroup(birth, items, new Set(), day(0)), null);
  assert.equal(bannerGroup(birth, items, new Set(), day(14))?.dueDate, day(28));
  assert.equal(bannerGroup(birth, items, new Set(), day(13)), null);
  assert.deepEqual(bannerGroup(birth, items, new Set(), day(14))?.items.map((i) => i.id), ["a", "b"]);
  const od = bannerGroup(birth, items, new Set(["b"]), day(30));
  assert.equal(od?.overdue, true);
  assert.deepEqual(od?.items.map((i) => i.id), ["a"]);
  assert.equal(bannerGroup(birth, items, new Set(["a", "b", "c"]), day(30)), null);
  assert.equal(bannerGroup(birth, items, new Set(), day(28))?.overdue, false);
});

test("upcomingReminderDates", () => {
  const items = [it("a", 0), it("b", 4), it("c", 4), it("d", 8), it("e", 12)];
  const r = upcomingReminderDates(birth, items, new Set(["d"]), day(10));
  assert.deepEqual(r, [
    { dueDate: day(28), names: ["b", "c"] },
    { dueDate: day(84), names: ["e"] },
  ]);
  assert.equal(upcomingReminderDates(birth, items, new Set(), day(0), 2).length, 2);
  assert.equal(upcomingReminderDates(birth, items, new Set(), day(28))[0].dueDate, day(56)); // due today is excluded
});
