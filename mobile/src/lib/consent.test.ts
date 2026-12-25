import assert from "node:assert/strict";
import { test } from "node:test";
import { collectionOn, CONSENT_KEY, crashPrompt, readConsent, writeConsent, type Consent } from "./consent.ts";

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItemSync: (k: string) => m.get(k) ?? null, setItemSync: (k: string, v: string) => void m.set(k, v) };
};

test("defaults to undecided, also for a damaged value", () => {
  assert.equal(readConsent(mem()), "undecided");
  assert.equal(readConsent(mem({ [CONSENT_KEY]: "maybe" })), "undecided");
});

test("a choice persists and can be changed", () => {
  const s = mem();
  assert.equal(writeConsent(s, true), "on");
  assert.equal(readConsent(s), "on");
  writeConsent(s, false);
  assert.equal(readConsent(s), "off");
});

test("collection is on only for an explicit yes", () => {
  assert.deepEqual((["undecided", "off", "on"] as const).map(collectionOn), [false, false, true]);
});

test("crash prompt decision table", () => {
  const p = (c: Consent, u: boolean, k: boolean) => crashPrompt(c, u, k);
  assert.equal(p("undecided", true, true), null);
  assert.equal(p("off", true, true), "ask-send");
  assert.equal(p("off", false, true), null);
  assert.equal(p("on", false, true), "tell-us");
  assert.equal(p("on", true, true), "tell-us");
  assert.equal(p("on", false, false), null);
});
