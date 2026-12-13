import assert from "node:assert/strict";
import { test } from "node:test";
import { canSave, parseISO, unsavedFiles } from "./compose.ts";

test("canSave needs note or photo, and a valid date", () => {
  assert.equal(canSave("  ", 0, true), false);
  assert.equal(canSave("hi", 0, true), true);
  assert.equal(canSave("", 1, true), true);
  assert.equal(canSave("hi", 1, false), false);
});
test("unsavedFiles", () => assert.deepEqual(unsavedFiles(["a", "b"], ["b", "c"]), ["a"]));
test("parseISO is local", () => {
  const d = parseISO("2026-03-05")!;
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate()], [2026, 2, 5]);
});
test("parseISO rejects bad dates", () => {
  for (const b of ["2026-02-31", "nope", "2026-3-5", "", undefined]) assert.equal(parseISO(b), null);
});
