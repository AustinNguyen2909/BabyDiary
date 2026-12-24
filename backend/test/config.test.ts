import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = (qs: string, init: RequestInit = {}) => exports.default.fetch("https://api.test/v1/config" + qs, init);
const setRow = (key: string, value: unknown) =>
  env.DB.prepare("INSERT OR REPLACE INTO config (key, value_json, updated_at) VALUES (?, ?, ?)")
    .bind(key, typeof value === "string" ? value : JSON.stringify(value), new Date().toISOString())
    .run();

beforeEach(async () => {
  await env.DB.exec("DELETE FROM config");
});

describe("GET /v1/config", () => {
  it("serves repeat calls from the cache, ignoring version", async () => {
    await setRow("minVersion", { ios: "1.3.0", android: "1.1.0" });
    await (await get("?platform=ios&version=1.0.0")).text();
    // The cache is filled in waitUntil, after the answer: wait for it.
    await vi.waitFor(async () => expect(await (caches as unknown as { default: Cache }).default.match("https://api.test/v1/config?platform=ios")).toBeTruthy());
    await setRow("minVersion", { ios: "9.9.9", android: "1.1.0" });
    expect(((await (await get("?platform=ios&version=2.0.0")).json()) as any).minVersion).toBe("1.3.0");
  });
  it("answers defaults with no rows", async () => {
    const res = await get("?platform=ios");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ minVersion: "1.0.0", flags: {} });
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
  });
  it("answers the admin's rows per platform", async () => {
    await setRow("minVersion", { ios: "1.3.0", android: "1.1.0" });
    await setRow("updateMessage", { en: "Please update", vi: "Hãy cập nhật" });
    await setRow("announcement", {});
    await setRow("flags", { newHome: true, beta: false });
    expect(await (await get("?platform=ios&version=1.0.0")).json()).toEqual({
      minVersion: "1.3.0",
      updateMessage: { en: "Please update", vi: "Hãy cập nhật" },
      flags: { newHome: true, beta: false },
    });
    expect(((await (await get("?platform=android")).json()) as any).minVersion).toBe("1.1.0");
  });
  it("includes announcement when set", async () => {
    await setRow("announcement", { en: "Hello", ja: "" });
    expect(((await (await get("?platform=ios")).json()) as any).announcement).toEqual({ en: "Hello" });
  });
  it("falls back per key when a row is corrupt", async () => {
    await setRow("minVersion", "{not json");
    await setRow("flags", ["nope"]);
    await setRow("updateMessage", { en: "Still here" });
    expect(await (await get("?platform=android")).json()).toEqual({ minVersion: "1.0.0", updateMessage: { en: "Still here" }, flags: {} });
  });
  it("falls back to 1.0.0 for a bad version of one platform only", async () => {
    await setRow("minVersion", { ios: "abc", android: "2.0.0" });
    expect(((await (await get("?platform=ios")).json()) as any).minVersion).toBe("1.0.0");
    expect(((await (await get("?platform=android")).json()) as any).minVersion).toBe("2.0.0");
  });
  it("400 for a missing or bad platform or version", async () => {
    for (const qs of ["", "?platform=windows", "?platform=ios&version=1.2", "?platform=ios&version=a.b.c"]) {
      const res = await get(qs);
      expect(res.status).toBe(400);
      expect(((await res.json()) as any).error.code).toBe("invalid");
    }
  });
  it("405 for other methods, with Allow", async () => {
    const res = await get("?platform=ios", { method: "POST" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET");
    expect((await get("?platform=ios", { method: "HEAD" })).status).toBe(405);
  });
  it("403 for a foreign Origin", async () => {
    expect((await get("?platform=ios", { headers: { origin: "https://evil.test" } })).status).toBe(403);
  });
});
