import assert from "node:assert/strict";
import { test } from "node:test";

import { cardText, isShareable } from "./share-card.ts";

test("only diary and milestone are shareable", () => {
  assert.deepEqual(["diary", "milestone", "vaccine", "health", "growth"].map(isShareable), [true, true, false, false, false]);
});

test("card text: note, then milestone label, then tag, then category", () => {
  assert.equal(cardText({ note: " Hi ", milestone_tag: "x" }, "First smile", "Diary"), "Hi");
  assert.equal(cardText({ note: "  ", milestone_tag: "smile" }, "First smile", "Milestone"), "First smile");
  assert.equal(cardText({ note: null, milestone_tag: "custom" }, null, "Milestone"), "custom");
  assert.equal(cardText({ note: null, milestone_tag: null }, null, "Diary"), "Diary");
});
