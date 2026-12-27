import assert from "node:assert/strict";
import { test } from "node:test";

import { parseTheme } from "./theme-choice.ts";

test("stored value: a known theme is kept, anything else follows the phone", () => {
  for (const v of [null, undefined, "system", "", "Pink", "garbage"]) assert.equal(parseTheme(v), null, String(v));
  for (const v of ["dark", "light", "pink"]) assert.equal(parseTheme(v), v);
});
