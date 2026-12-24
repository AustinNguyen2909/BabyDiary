import test from "node:test";
import assert from "node:assert/strict";
import { windows, windowsByLang, weekContent } from "../lib/weeks.ts";
import { scheduleFor, vaccineNames } from "../lib/vaccines.ts";
import us from "./vaccines/US_CDC.json" with { type: "json" };
import vn from "./vaccines/VN_MOH.json" with { type: "json" };
import uk from "./vaccines/UK_NHS.json" with { type: "json" };
import au from "./vaccines/AU_NIP.json" with { type: "json" };

const langs = ["vi", "es", "ja", "ko", "zh-Hans"] as const;
const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);
const ids = [...new Set([us, vn, uk, au].flatMap((s) => s.items.map((i) => i.id)))].sort();

for (const l of langs) {
  test(`weeks structure matches English: ${l}`, () => {
    const tr = windowsByLang[l];
    assert.equal(tr.length, windows.length);
    tr.forEach((w, i) => {
      const e = windows[i];
      assert.equal(w.fromWeek, e.fromWeek);
      assert.equal(w.toWeek, e.toWeek);
      assert.equal(w.phase.isLeapWindow, e.phase.isLeapWindow);
      assert.equal(w.phase.notice.length, e.phase.notice.length);
      assert.equal(w.phase.support.length, e.phase.support.length);
      assert.deepEqual(w.focusCards.map((c) => [c.id, c.category]), e.focusCards.map((c) => [c.id, c.category]));
    });
    assert.equal(strings(tr).length, strings(windows).length); // no text field dropped
    assert.ok(strings(tr).every((s) => s.trim()));
  });
  test(`vaccine names cover all ids: ${l}`, () => {
    assert.deepEqual(Object.keys(vaccineNames[l]).sort(), ids);
    assert.ok(Object.values(vaccineNames[l]).every((s) => s.trim()));
  });
}

test("weekContent / scheduleFor use the language", () => {
  assert.notEqual(weekContent(1, "vi")!.phase.title, weekContent(1)!.phase.title);
  const ja = scheduleFor("VN", "ja")!, en = scheduleFor("VN")!;
  assert.deepEqual(ja.items.map(({ id, ageWeeks }) => [id, ageWeeks]), en.items.map(({ id, ageWeeks }) => [id, ageWeeks]));
  assert.equal(ja.items[0].name, vaccineNames.ja[en.items[0].id]);
  assert.notEqual(ja.items[0].name, en.items[0].name);
  const id = en.items[0].id, name = vaccineNames.ja[id];
  try {
    delete vaccineNames.ja[id];
    assert.equal(scheduleFor("VN", "ja")!.items[0].name, en.items[0].name);
  } finally {
    vaccineNames.ja[id] = name;
  }
});

test("weekContent falls back to English when a language has no window", () => {
  const saved = windowsByLang.vi;
  try {
    windowsByLang.vi = [];
    assert.equal(weekContent(1, "vi")?.phase.title, weekContent(1)?.phase.title);
  } finally {
    windowsByLang.vi = saved;
  }
});
