import assert from "node:assert/strict";
import { test } from "node:test";

import { parseTheme, splitTheme } from "./theme-choice.ts";

test("stored value: a known pick is kept", () => {
  for (const mode of ["dark", "light", "auto"])
    for (const colour of ["orange", "pink", "green"]) assert.equal(parseTheme(`${mode}-${colour}`), `${mode}-${colour}`);
});

test("stored value: the old three themes map to a mode and colour", () => {
  assert.equal(parseTheme("dark"), "dark-orange");
  assert.equal(parseTheme("light"), "light-orange");
  assert.equal(parseTheme("pink"), "light-pink");
});

test("stored value: anything else follows the phone in orange", () => {
  for (const v of [null, undefined, "system", "", "Pink", "garbage", "dark-blue", "auto", "dark-pink-x", "toString"]) assert.equal(parseTheme(v), "auto-orange", String(v));
});

test("splitTheme gives the mode and the colour", () => {
  assert.deepEqual(splitTheme("auto-green"), ["auto", "green"]);
});
