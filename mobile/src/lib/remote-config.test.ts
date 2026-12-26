import assert from "node:assert/strict";
import { test } from "node:test";

import { announcement, CONFIG_KEY, dismissAnnouncement, loadConfig, needsUpdate, parseConfig, refreshConfig, updateMessage } from "./remote-config.ts";

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItemSync: (k: string) => m.get(k) ?? null, setItemSync: (k: string, v: string) => void m.set(k, v) };
};
const reply = (status: number, body: unknown) => async () => ({ status, json: async () => body });

test("needsUpdate compares numbers, and fails open", () => {
  const cases: [string | null, string | undefined, boolean][] = [
    ["1.9.0", "1.10.0", true],
    ["1.10.0", "1.9.0", false],
    ["1.0.0", "1.0.0", false],
    ["1.9.9", "2.0.0", true],
    ["2.0.0", "1.9.9", false],
    ["1.0.0", "1.0.1", true],
    [null, "9.0.0", false],
    ["1.0", "9.0.0", false],
    ["1.0.0-beta", "9.0.0", false],
    ["1.0.0", undefined, false],
    ["1.0.0", "latest", false],
  ];
  for (const [installed, min, want] of cases) assert.equal(needsUpdate(installed, min), want, `${installed} vs ${min}`);
});

test("parseConfig keeps only what is valid", () => {
  for (const bad of [null, undefined, 3, "x", [], {}, { minVersion: 2 }, { minVersion: "2.0" }]) assert.equal(parseConfig(bad), null);
  assert.deepEqual(
    parseConfig({ minVersion: "2.0.0", updateMessage: { en: " Hi ", vi: 4, ja: " ", fr: "Salut" }, flags: { a: true } }),
    { minVersion: "2.0.0", updateMessage: { en: "Hi" }, announcement: {} },
  );
  assert.deepEqual(parseConfig({ minVersion: "2.0.0", updateMessage: "no", announcement: { en: " News ", ko: 1 } }), {
    minVersion: "2.0.0",
    updateMessage: {},
    announcement: { en: "News" },
  });
});

test("announcement: language fallback, dismissal by content, withdrawal", () => {
  const store = mem();
  const config = (texts?: object) => parseConfig({ minVersion: "1.0.0", announcement: texts });
  const first = config({ en: "News", vi: "Tin" });
  assert.equal(announcement(first, store, "vi")?.text, "Tin");
  assert.equal(announcement(first, store, "ja")?.text, "News");
  assert.equal(announcement(config({ vi: "Tin" }), store, "ja"), null);
  dismissAnnouncement(store, announcement(first, store, "en")!.id);
  assert.equal(announcement(first, store, "en"), null);
  assert.equal(announcement(first, store, "vi"), null);
  assert.equal(announcement(config({ en: "More news", vi: "Tin" }), store, "en")?.text, "More news");
  assert.equal(announcement(config(), store, "en"), null);
  assert.equal(announcement(null, store, "en"), null);
});

test("a config stored before announcements still loads", () => {
  const old = JSON.stringify({ minVersion: "2.0.0", updateMessage: { en: "Hi" } });
  assert.deepEqual(loadConfig(mem({ [CONFIG_KEY]: old })), { minVersion: "2.0.0", updateMessage: { en: "Hi" }, announcement: {} });
});

test("updateMessage: own language, then English, then none", () => {
  const c = { minVersion: "2.0.0", updateMessage: { en: "Hi", vi: "Chào" }, announcement: {} };
  assert.equal(updateMessage(c, "vi"), "Chào");
  assert.equal(updateMessage(c, "ja"), "Hi");
  assert.equal(updateMessage({ ...c, updateMessage: {} }, "ja"), null);
});

test("refreshConfig stores a good answer, sends only the platform, and lifts a block", async () => {
  const store = mem();
  const urls: string[] = [];
  const get = (min: string) => (url: string) => (urls.push(url), reply(200, { minVersion: min, flags: {} })());
  await refreshConfig({ store, fetch: get("2.0.0"), platform: "ios" });
  assert.equal(needsUpdate("1.0.0", loadConfig(store)?.minVersion), true);
  await refreshConfig({ store, fetch: get("1.0.0"), platform: "ios" });
  assert.equal(needsUpdate("1.0.0", loadConfig(store)?.minVersion), false);
  assert.match(urls[0], /\/v1\/config\?platform=ios$/);
});

test("refreshConfig keeps the stored answer on any failure", async () => {
  const kept = JSON.stringify({ minVersion: "2.0.0", updateMessage: {} });
  const fails = [
    reply(500, { minVersion: "1.0.0" }),
    reply(200, { nope: 1 }),
    async () => ({ status: 200, json: async () => JSON.parse("<html>") }),
    async () => { throw new Error("offline"); },
  ];
  for (const fetch of fails) {
    const store = mem({ [CONFIG_KEY]: kept });
    assert.equal(await refreshConfig({ store, fetch, platform: "android" }), null);
    assert.equal(store.getItemSync(CONFIG_KEY), kept);
  }
});

test("a damaged or failing store never throws", async () => {
  assert.equal(loadConfig(mem()), null);
  assert.equal(loadConfig(mem({ [CONFIG_KEY]: "{oops" })), null);
  const broken = { getItemSync: () => { throw new Error("no"); }, setItemSync: () => { throw new Error("no"); } };
  assert.equal(loadConfig(broken), null);
  assert.equal(announcement(parseConfig({ minVersion: "1.0.0", announcement: { en: "News" } }), broken, "en"), null);
  dismissAnnouncement(broken, "x");
  assert.equal((await refreshConfig({ store: broken, fetch: reply(200, { minVersion: "2.0.0" }), platform: "ios" }))?.minVersion, "2.0.0");
});
