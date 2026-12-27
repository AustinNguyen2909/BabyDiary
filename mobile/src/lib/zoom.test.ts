import assert from "node:assert/strict";
import { test } from "node:test";

import { bound, fit, pageAfter } from "./zoom.ts";

test("fit keeps the whole picture inside the box", () => {
  assert.deepEqual(fit(2000, 1000, 400, 800), { width: 400, height: 200 });
  assert.deepEqual(fit(1000, 2000, 400, 600), { width: 300, height: 600 });
});

test("bound: centred until the picture is larger than the box, then up to its edge", () => {
  assert.equal(bound(50, 1, 400, 400) === 0, true);
  assert.equal(bound(50, 2.5, 200, 800) === 0, true); // still shorter than the screen
  assert.equal(bound(999, 2, 400, 400), 200);
  assert.equal(bound(-999, 2, 400, 400), -200);
  assert.equal(bound(30, 2, 400, 400), 30);
});

test("pageAfter: far or fast enough moves one page, never past the ends", () => {
  assert.equal(pageAfter(1, -101, 0, 400, 3), 2);
  assert.equal(pageAfter(1, 101, 0, 400, 3), 0);
  assert.equal(pageAfter(1, -40, -900, 400, 3), 2);
  assert.equal(pageAfter(1, -40, 0, 400, 3), 1);
  assert.equal(pageAfter(0, 300, 0, 400, 3), 0);
  assert.equal(pageAfter(2, -300, 0, 400, 3), 2);
});
