import assert from "node:assert/strict";
import { test } from "node:test";
import { bookHtml, bookMonths, trimNote, yearCount, yearMonths } from "./book.ts";
import { earliestEntryDate } from "./calendar.ts";
import { addDays, addMonths } from "./date.ts";
import { translate } from "../i18n/index.ts";
import type { Entry } from "./db.ts";

const e = (o: Partial<Entry> & { date: string }): Entry => ({ id: o.date + Math.random(), category: "diary", note: null, milestone_tag: null, created_at: o.date + "T10:00:00Z", photos: [], audio: null, ...o });

test("month math clamps to month end", () => {
  assert.equal(addMonths("2025-01-31", 1), "2025-02-28");
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(addMonths("2024-02-29", 12), "2025-02-28");
});

test("year range and months", () => {
  const ms = yearMonths("2025-01-31", 1, "2030-01-01");
  assert.equal(ms.length, 22); // 10 months before birth + 12
  assert.deepEqual(ms[0], { k: -10, from: "2024-03-31", to: "2024-04-29" });
  assert.equal(ms[9].to, "2025-01-30"); // the day before birth
  assert.deepEqual(ms[10], { k: 0, from: "2025-01-31", to: "2025-02-27" });
  assert.deepEqual(ms[11], { k: 1, from: "2025-02-28", to: "2025-03-30" });
  assert.equal(ms[21].to, "2026-01-30"); // year end = birth + 1y - 1 day
  const leap = yearMonths("2024-02-29", 1, "2030-01-01");
  assert.equal(leap[21].to, "2025-02-27");
  assert.equal(yearMonths("2024-02-29", 2, "2030-01-01")[0].from, "2025-02-28");
});

test("clipped to today and years counted", () => {
  const ms = yearMonths("2025-01-10", 1, "2025-03-15").filter((m) => m.k >= 0);
  assert.deepEqual(ms.map((m) => m.k), [0, 1, 2]);
  assert.equal(ms[2].to, "2025-03-15");
  assert.equal(yearCount("2025-01-10", "2025-01-09"), 0);
  assert.equal(yearCount("2025-01-10", "2025-01-10"), 1);
  assert.equal(yearCount("2025-01-10", "2026-01-10"), 2);
});

test("grouping caps and skips empty months", () => {
  const entries = [
    e({ date: "2025-01-12", photos: ["a", "b", "c"], audio: { file_name: "v", duration_ms: 1 } }),
    e({ date: "2025-01-13", photos: ["d", "e"], note: "n1" }),
    e({ date: "2025-01-14", note: "n2" }),
    e({ date: "2025-01-15", note: "n3" }),
    e({ date: "2025-01-16", note: "n4", category: "vaccine" }),
    e({ date: "2025-01-17", category: "milestone", milestone_tag: "First smile", note: "so cute" }),
    e({ date: "2025-03-20", note: "later" }),
  ];
  const ms = bookMonths("2025-01-10", 1, "2025-12-31", entries);
  assert.deepEqual(ms.map((m) => m.k), [0, 2]); // month 1 empty -> skipped
  assert.deepEqual(ms[0].photos, ["a", "b", "c", "d"]);
  assert.deepEqual(ms[0].notes, ["n1", "n2", "n3"]);
  assert.deepEqual(ms[0].milestones, [{ tag: "First smile", note: "so cute" }]);
  assert.equal(ms[0].voice, 1);
  assert.equal(trimNote("x".repeat(300)).length, 281);
});

test("html escapes user text and omits empty cover", () => {
  const months = bookMonths("2025-01-10", 1, "2025-12-31", [e({ date: "2025-01-12", note: "<script>alert(1)</script> & co" })]);
  const html = bookHtml({ name: "<b>Mia</b>", birth: "2025-01-10", year: 1, months }, (k, p) => translate("en", k, p), "en", (d) => d);
  assert.ok(!html.includes("<script>") && !html.includes("<b>Mia"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt; &amp; co"));
  assert.ok(!html.includes("<img"));
});

test("month 0 page says first month, month 1 keeps the age title", () => {
  const months = bookMonths("2025-01-10", 1, "2025-12-31", [e({ date: "2025-01-12", note: "a" }), e({ date: "2025-02-12", note: "b" })]);
  const html = bookHtml({ name: "Mia", birth: "2025-01-10", year: 1, months }, (k, p) => translate("en", k, p), "en", (d) => d);
  assert.ok(html.includes("<h2>First month</h2>") && !html.includes("0 months"));
  assert.ok(html.includes("<h2>1 month</h2>"));
});

test("the first and last allowed days land in exactly one month of one year", () => {
  for (const birth of ["2025-01-10", "2025-12-31"]) {
    const today = "2027-12-31";
    const days = [earliestEntryDate(birth), addDays(birth, -1), birth, addDays(addMonths(birth, 12), -1), addMonths(birth, 12)];
    const placed = days.map((d) => [1, 2].flatMap((y) => yearMonths(birth, y, today).filter((m) => d >= m.from && d <= m.to).map((m) => m.k)));
    assert.deepEqual(placed, [[-10], [-1], [0], [11], [12]]);
  }
});

test("entries from before birth open year 1 and stay out of year 2 and the cover", () => {
  const entries = [e({ date: "2024-08-01", note: "scan day", photos: ["scan"] }), e({ date: "2025-01-12", photos: ["baby"] }), e({ date: "2026-01-12", note: "one" })];
  const months = bookMonths("2025-01-10", 1, "2026-02-01", entries);
  assert.deepEqual(months.map((m) => m.k), [-6, 0]);
  const html = (ms: typeof months) => bookHtml({ name: "Mia", birth: "2025-01-10", year: 1, months: ms }, (k, p) => translate("en", k, p), "en", (d) => d);
  assert.ok(html(months).includes("<h2>Before birth</h2>"));
  const cover = (h: string) => /<img src="([^"]*)"/.exec(h)?.[1];
  assert.equal(cover(html(months)), "baby");
  assert.equal(cover(html(months.slice(0, 1))), "scan"); // the only photo there is
  assert.deepEqual(bookMonths("2025-01-10", 2, "2026-02-01", entries).map((m) => m.k), [12]);
});
