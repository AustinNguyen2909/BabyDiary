import assert from "node:assert/strict";
import { test } from "node:test";
import { canSave, formatDuration, parseISO, twinsFor, unsavedFiles } from "./compose.ts";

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

test("twinsFor offers a twin from 10 months before its birth, not earlier", () => {
  const bs = [{ id: "a", birth_date: "2026-01-01" }, { id: "b", birth_date: "2026-01-01" }, { id: "c", birth_date: "2026-03-01" }];
  assert.deepEqual(twinsFor(bs, "a", "2025-02-28").map((b) => b.id), []);
  assert.deepEqual(twinsFor(bs, "a", "2025-03-01").map((b) => b.id), ["b"]);
  assert.deepEqual(twinsFor(bs, "a", "2025-05-01").map((b) => b.id), ["b", "c"]);
});
