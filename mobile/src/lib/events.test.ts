import assert from "node:assert/strict";
import { test } from "node:test";

import { monitoring, safeError, sizeBucket } from "./events.ts";

const everything = (e: Error) => JSON.stringify([e.name, e.message, e.stack, Object.entries(e)]);

test("safeError never carries the message", () => {
  const e = safeError("photo_save", new Error("Ann Smith /Users/ann/photos/a.jpg"));
  assert.doesNotMatch(everything(e), /Ann|ann|a\.jpg/);
  assert.equal(e.name, "AppError");
  assert.equal(e.message, "photo_save Error");
  assert.match(e.stack!, /^AppError: photo_save Error\n\s*at /);
});

test("safeError strips a multi-line message that looks like frames", () => {
  const e = safeError("db_read", new Error("bad row\n    at Ann (diary:1:2)\nAnn's note"));
  assert.doesNotMatch(everything(e), /Ann|bad row|diary:/);
  assert.match(e.stack!, /\n\s*at /);
});

test("safeError keeps no frames when the message is not in the stack", () => {
  const e = { name: "Error", message: "changed", stack: "Error: first\n    at Ann (diary:1:2)" };
  assert.equal(safeError("db_read", e).stack, "AppError: db_read Error");
});

test("safeError prefers a safe code, then a safe name", () => {
  assert.equal(safeError("export", Object.assign(new Error("x"), { code: "ERR_NO_SPACE" })).message, "export ERR_NO_SPACE");
  assert.equal(safeError("export", Object.assign(new TypeError("x"), { code: "/a/path" })).message, "export TypeError");
  assert.equal(safeError("export", { code: 5, name: "Ann Smith" }).message, "export");
});

test("safeError accepts anything thrown", () => {
  const hostile = Object.defineProperties({}, {
    code: { get: () => { throw new Error("no"); } },
    stack: { value: "Error: Ann\n    at x (f:1:1)" },
    message: { get: () => { throw new Error("no"); } },
  });
  for (const v of ["Ann Smith", null, undefined, 3, Object.freeze({ message: "Ann" }), hostile]) {
    const e = safeError("restore", v);
    assert.equal(e.stack, "AppError: restore");
  }
});

test("sizeBucket edges", () => {
  assert.deepEqual(
    [0, 9_999_999, 10_000_000, 99_999_999, 100_000_000, 1_000_000_000, 1_000_000_001].map(sizeBucket),
    ["<10MB", "<10MB", "10-100MB", "10-100MB", "100MB-1GB", "100MB-1GB", ">1GB"],
  );
});

test("monitoring falls back to doing nothing where Firebase cannot load", async () => {
  const m = await monitoring();
  m.track("book_opened");
  assert.equal(await m.traced("x", async () => 1), 1);
});
