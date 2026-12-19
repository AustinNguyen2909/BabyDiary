import assert from "node:assert/strict";
import { test } from "node:test";
import { LOCK_AFTER_MS, shouldLock } from "./app-lock.ts";

test("locks only after 60 s in the background", () => {
  assert.equal(shouldLock(1000, 1000 + LOCK_AFTER_MS - 1, true), false);
  assert.equal(shouldLock(1000, 1000 + LOCK_AFTER_MS, true), true);
});

test("never locks when disabled or never backgrounded", () => {
  assert.equal(shouldLock(0, 10 * LOCK_AFTER_MS, false), false);
  assert.equal(shouldLock(null, 10 * LOCK_AFTER_MS, true), false);
});
