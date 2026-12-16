import assert from "node:assert/strict";
import { test } from "node:test";
import { weekContent, windows } from "./weeks.ts";

const words = (s: string) => s.trim().split(/\s+/).length;

test("windows cover 0..52 with no gaps or overlaps, none after", () => {
  assert.equal(windows[0].fromWeek, 0);
  windows.forEach((w, i) => i && assert.equal(w.fromWeek, windows[i - 1].toWeek + 1));
  assert.equal(windows.at(-1)!.toWeek, 52);
  for (let k = 0; k <= 52; k++) assert.ok(weekContent(k), `week ${k}`);
  assert.equal(weekContent(53), null);
});

test("editorial limits", () => {
  const ids = new Set<string>();
  for (const w of windows) {
    assert.ok(words(w.phase.title) <= 6);
    for (const b of [...w.phase.notice, ...w.phase.support]) assert.ok(words(b) <= 15, b);
    assert.ok(w.phase.notice.length >= 2 && w.phase.notice.length <= 3);
    assert.ok(w.phase.support.length >= 2 && w.phase.support.length <= 3);
    assert.deepEqual(w.focusCards.map((c) => c.category).sort(), ["health_routine", "play_connection", "safety_care"]);
    for (const c of w.focusCards) {
      assert.ok(words(c.title) <= 6, c.title);
      assert.ok(c.preview.length <= 140, `${c.id} preview ${c.preview.length}`);
      assert.ok(!ids.has(c.id));
      ids.add(c.id);
    }
  }
});

test("no prescriptive words", () => {
  assert.ok(!/\b(must|should)\b/i.test(JSON.stringify(windows)));
});
