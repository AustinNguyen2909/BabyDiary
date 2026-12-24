import assert from "node:assert/strict";
import { test } from "node:test";

import { filterEntries, monthsOfLife } from "./search.ts";

const mk = (date: string, note: string | null, category = "diary", milestone_tag: string | null = null) => ({ date, note, category, milestone_tag });
const run = (items: ReturnType<typeof mk>[], o: Partial<Parameters<typeof filterEntries>[1]> = {}) =>
  filterEntries(items, { query: "", category: "all", month: null, birth: "2026-01-01", label: (t) => t, ...o }).length;

test("accents, đ and case", () => {
  const items = [mk("2026-02-01", "Bà ngoại đến thăm")];
  for (const q of ["ba", "BA", "bà", "d", "đến", "den", "ĐẾN"]) assert.equal(run(items, { query: q }), 1, q);
  assert.equal(run(items, { query: "xyz" }), 0);
});

test("Hangul and kana keep their letters", () => {
  assert.equal(run([mk("2026-02-01", "일기")], { query: "이" }), 0);
  assert.equal(run([mk("2026-02-01", "첫 미소")], { query: "미소" }), 1);
  assert.equal(run([mk("2026-02-01", "が")], { query: "か" }), 0);
  assert.equal(run([mk("2026-02-01", "Mơ ước, Mưa")], { query: "mo uoc mua" }), 0); // spaces kept, not word-split
  assert.equal(run([mk("2026-02-01", "Mơ ước")], { query: "mo uoc" }), 1);
  assert.equal(run([mk("2026-02-01", "Mưa")], { query: "mua" }), 1);
});

test("Japanese and Chinese substrings", () => {
  const items = [mk("2026-02-01", "初めて歩いた"), mk("2026-02-02", "今天笑了")];
  assert.equal(run(items, { query: "歩" }), 1);
  assert.equal(run(items, { query: "笑" }), 1);
});

test("empty query, All, any age keeps everything", () => {
  assert.equal(run([mk("2026-02-01", null), mk("2026-03-01", "x")]), 2);
});

test("category filter", () => {
  const items = [mk("2026-02-01", "a", "diary"), mk("2026-02-01", "a", "health")];
  assert.equal(run(items, { category: "health" }), 1);
});

test("age month boundary from Jan 31", () => {
  const items = [mk("2026-02-27", "a"), mk("2026-02-28", "a"), mk("2026-03-29", "a"), mk("2026-03-30", "a"), mk("2026-03-31", "a")];
  assert.equal(run(items, { month: 1, birth: "2026-01-31" }), 3); // Feb 28 .. Mar 30
  assert.equal(run(items, { month: 0, birth: "2026-01-31" }), 1);
  assert.equal(run(items, { month: 2, birth: "2026-01-31" }), 1); // Mar 31 on
});

test("milestone label match", () => {
  const items = [mk("2026-02-01", null, "milestone", "first_smile")];
  assert.equal(run(items, { query: "Sorriso", label: () => "Primera sonrisa" }), 0);
  assert.equal(run(items, { query: "sonrisa", label: () => "Primera sonrisa" }), 1);
});

test("monthsOfLife", () => {
  assert.equal(monthsOfLife("2026-01-31", "2026-02-27"), 0);
  assert.equal(monthsOfLife("2026-01-31", "2026-02-28"), 1);
  assert.equal(monthsOfLife("2026-01-01", "2026-01-01"), 0);
});
