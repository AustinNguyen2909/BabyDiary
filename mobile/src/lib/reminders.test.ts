import assert from "node:assert/strict";
import { test } from "node:test";
import { translate } from "../i18n/index.ts";
import { allBabiesPlan, reminderPlan, tappedBabyId } from "./reminders.ts";
import { scheduleFor, type VaccineItem } from "./vaccines.ts";

const it = (id: string, ageWeeks: number): VaccineItem => ({ id, name: id, ageWeeks, windowWeeks: 0 });
const scheduleItems = () => scheduleFor("US")!.items;
const now = new Date(2026, 0, 1, 8, 0); // local
const en: Parameters<typeof reminderPlan>[6] = (k, p) => translate("en", k, p);

test("two triggers per date at 09:00 local", () => {
  const p = reminderPlan("r1", "Rio", "2026-01-01", [it("a", 4)], new Set(), now, en); // due 2026-01-29
  assert.equal(p.length, 2);
  assert.deepEqual(p.map((r) => r.date.getTime()), [new Date(2026, 0, 22, 9).getTime(), new Date(2026, 0, 28, 9).getTime()]);
  assert.equal(p[0].body, "Rio's vaccines are coming up next week: a");
  assert.equal(p[1].body, "Rio's vaccines are tomorrow: a");
  assert.equal(p[0].title, "Vaccines coming up");
});

test("past triggers dropped", () => {
  const p = reminderPlan("r1", "Rio", "2025-12-29", [it("a", 1)], new Set(), now, en); // due 2026-01-05 (4 days): only 1-day reminder
  assert.equal(p.length, 1);
  assert.match(p[0].body, /tomorrow/);
  assert.equal(reminderPlan("r1", "Rio", "2025-12-29", [it("a", 1)], new Set(["a"]), now, en).length, 0);
});

test("per-baby cap of 20 triggers", () => {
  const items = Array.from({ length: 15 }, (_, i) => it(`v${i}`, i + 2));
  assert.equal(reminderPlan("r1", "Rio", "2026-01-01", items, new Set(), now, en).length, 20);
});

test("ids are unique for twins with the same birth date and country, and carry babyId", () => {
  const a = reminderPlan("a", "Rio", "2026-01-01", [it("x", 4)], new Set(), now, en);
  const b = reminderPlan("b", "Kai", "2026-01-01", [it("x", 4)], new Set(), now, en);
  const ids = [...a, ...b].map((r) => r.id);
  assert.equal(new Set(ids).size, 4);
  assert.equal(a[0].id, "vaccine-a-2026-01-29-7");
  assert.ok(a.every((r) => r.babyId === "a") && b.every((r) => r.babyId === "b"));
});

const baby = (id: string, birth: string, country = "US") => ({ id, name: id, birth_date: birth, country });

test("merged plan is sorted by trigger date across babies", () => {
  const p = allBabiesPlan([baby("a", "2026-01-01"), baby("b", "2025-12-29")], new Map(), now, en, "en");
  const t = p.map((r) => r.date.getTime());
  assert.deepEqual(t, [...t].sort((x, y) => x - y));
  assert.deepEqual(new Set(p.map((r) => r.babyId)), new Set(["a", "b"]));
});

test("total cap of 60 keeps the nearest across 6 babies", () => {
  const babies = ["a", "b", "c", "d", "e", "f"].map((id, i) => baby(id, `2025-12-${20 + i}`));
  const all = babies.flatMap((b) => reminderPlan(b.id, b.name, b.birth_date, scheduleItems(), new Set(), now, en));
  const p = allBabiesPlan(babies, new Map(), now, en, "en");
  assert.ok(all.length > 60);
  assert.equal(p.length, 60);
  const cut = all.map((r) => r.date.getTime()).sort((x, y) => x - y)[59];
  assert.ok(p.every((r) => r.date.getTime() <= cut));
});

test("a baby without a schedule is skipped, others stay", () => {
  const p = allBabiesPlan([baby("a", "2026-01-01", "XX"), baby("b", "2026-01-01")], new Map(), now, en, "en");
  assert.ok(p.length > 0);
  assert.ok(p.every((r) => r.babyId === "b"));
});

test("done doses are per baby", () => {
  const items = scheduleItems();
  const done = new Map([["a", new Set(items.map((i) => i.id))]]);
  const p = allBabiesPlan([baby("a", "2026-01-01"), baby("b", "2026-01-01")], done, now, en, "en");
  assert.ok(p.every((r) => r.babyId === "b") && p.length > 0);
});

test("tapped baby: valid, unknown, garbage", () => {
  const list = [{ id: "a" }, { id: "b" }];
  assert.equal(tappedBabyId({ babyId: "b" }, list), "b");
  assert.equal(tappedBabyId({ babyId: "zz" }, list), null);
  assert.equal(tappedBabyId({ babyId: "a" }, []), null);
  for (const g of [null, undefined, "a", 5, [], {}, { babyId: 1 }, { babyId: null }]) assert.equal(tappedBabyId(g, list), null);
});

test("each baby follows its own country's schedule, named in the current language", () => {
  const vi: typeof en = (k, p) => translate("vi", k, p);
  const p = allBabiesPlan([baby("a", "2026-01-01", "US"), baby("b", "2026-01-01", "VN")], new Map(), now, vi, "vi");
  for (const [id, country] of [["a", "US"], ["b", "VN"]]) {
    const own = reminderPlan(id, id, "2026-01-01", scheduleFor(country, "vi")!.items, new Set(), now, vi);
    assert.deepEqual(new Set(p.filter((r) => r.babyId === id).map((r) => r.body)), new Set(own.map((r) => r.body)));
  }
});
