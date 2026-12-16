import assert from "node:assert/strict";
import { test } from "node:test";
import { canSave, formatDuration, parseISO, unsavedFiles } from "./compose.ts";

test("canSave needs note, photo or voice, and a valid date", () => {
  assert.equal(canSave("  ", 0, false, true), false);
  assert.equal(canSave("hi", 0, false, true), true);
  assert.equal(canSave("", 1, false, true), true);
  assert.equal(canSave("", 0, true, true), true);
  assert.equal(canSave("hi", 1, true, false), false);
});
test("formatDuration", () => {
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(9999), "0:09");
  assert.equal(formatDuration(120000), "2:00");
});
test("unsavedFiles", () => assert.deepEqual(unsavedFiles(["a", "b"], ["b", "c"]), ["a"]));
test("parseISO is local", () => {
  const d = parseISO("2026-03-05")!;
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate()], [2026, 2, 5]);
});
test("parseISO rejects bad dates", () => {
  for (const b of ["2026-02-31", "nope", "2026-3-5", "", undefined]) assert.equal(parseISO(b), null);
});
