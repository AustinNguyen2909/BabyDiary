import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { countReport } from "../src/rate";

const INSTALL = "2b1f6c0e-3c1a-4f5e-9a57-0a1b2c3d4e5f";
const ORIGIN = "https://babydiary.test";
const ctx = { waitUntil() {}, passThroughOnException() {} } as never;
const base = { kind: "problem", title: "T", body: "B", installId: INSTALL };

const post = (body: object = base, headers: Record<string, string> = {}) =>
  exports.default.fetch("https://api.test/v1/reports", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const withIp = (ip: string) => ({ "cf-connecting-ip": ip });
const errCode = async (res: Response) => ((await res.json()) as any).error.code;
const rateKeys = async () => (await env.DB.prepare("SELECT key FROM rate").all<{ key: string }>()).results.map((r) => r.key);

afterEach(() => vi.restoreAllMocks());

describe("rate limits", () => {
  it("allows 5 per hour per install, then 429 with Retry-After", async () => {
    for (let i = 0; i < 5; i++) expect((await post()).status).toBe(201);
    const res = await post();
    expect(res.status).toBe(429);
    expect(await errCode(res)).toBe("rate_limited");
    const retry = Number(res.headers.get("retry-after"));
    expect(retry).toBeGreaterThan(0);
    expect(retry).toBeLessThanOrEqual(3600);
    expect((await post({ ...base, installId: crypto.randomUUID() })).status).toBe(201);
  });
  it("limits an IP to 30 per hour across installs, stored hashed", async () => {
    for (let i = 0; i < 30; i++) expect((await post({ ...base, installId: crypto.randomUUID() }, withIp("203.0.113.9"))).status).toBe(201);
    expect((await post({ ...base, installId: crypto.randomUUID() }, withIp("203.0.113.9"))).status).toBe(429);
    expect((await post({ ...base, installId: crypto.randomUUID() }, withIp("203.0.113.10"))).status).toBe(201);
    expect((await rateKeys()).some((k) => k.includes("203.0.113"))).toBe(false);
    expect((await rateKeys()).filter((k) => k.startsWith("ip:h:")).length).toBe(2);
  });
  it("makes no IP key without the header, and deletes old rows", async () => {
    await env.DB.prepare("INSERT INTO rate (key, window_start, count) VALUES ('old', 0, 1)").run();
    expect((await post()).status).toBe(201);
    const keys = await rateKeys();
    expect(keys.some((k) => k.startsWith("ip:"))).toBe(false);
    expect(keys).not.toContain("old");
  });
  it("fails loudly without RATE_SALT", async () => {
    const res = await worker.fetch(new Request("https://api.test/v1/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(base) }), { ...env, RATE_SALT: undefined } as never, ctx);
    expect(res.status).toBe(500);
  });
  it("does not count invalid bodies", async () => {
    await post({ ...base, kind: "bogus" });
    expect(await rateKeys()).toEqual([]);
  });
});

describe("countReport (fixed clock, 10:30 UTC)", () => {
  const NOW = Date.UTC(2026, 5, 15, 10, 30, 0);
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  const hStart = Math.floor(NOW / HOUR) * HOUR;
  const dStart = Math.floor(NOW / DAY) * DAY;
  const seed = (key: string, start: number, count: number) => env.DB.prepare("INSERT INTO rate (key, window_start, count) VALUES (?, ?, ?)").bind(key, start, count).run();
  const count = (db = env.DB) => countReport(db, "salt", INSTALL, "203.0.113.1", NOW);
  const rows = async () => (await env.DB.prepare("SELECT key, count FROM rate").all<{ key: string; count: number }>()).results;

  it("returns the seconds until the hour window ends", async () => {
    await seed(`i:h:${INSTALL}:${hStart}`, hStart, 5);
    expect(await count()).toBe(1800);
  });
  it("returns the seconds until the day window ends", async () => {
    await seed(`i:d:${INSTALL}:${dStart}`, dStart, 20);
    expect(await count()).toBe(48600);
  });
  it("uses the longest exceeded window", async () => {
    await seed(`i:h:${INSTALL}:${hStart}`, hStart, 5);
    await seed(`i:d:${INSTALL}:${dStart}`, dStart, 20);
    expect(await count()).toBe(48600);
  });
  it("allows under the limits (null) and counts", async () => {
    expect(await count()).toBeNull();
    expect((await rows()).map((r) => r.count)).toEqual([1, 1, 1]);
  });
  it("does not touch other counters while already over a limit", async () => {
    await seed(`i:h:${INSTALL}:${hStart}`, hStart, 5);
    await seed(`i:d:${INSTALL}:${dStart}`, dStart, 3);
    for (let i = 0; i < 20; i++) expect(await count()).toBe(1800);
    expect(await rows()).toEqual([
      { key: `i:h:${INSTALL}:${hStart}`, count: 5 },
      { key: `i:d:${INSTALL}:${dStart}`, count: 3 },
    ]);
  });
});

describe("CORS", () => {
  const preflight = (origin: string) =>
    exports.default.fetch("https://api.test/v1/reports", { method: "OPTIONS", headers: { origin, "access-control-request-method": "POST" } });
  it("answers an allowed preflight", async () => {
    const res = await preflight(ORIGIN);
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-allow-methods")).toBe("POST, PUT");
    expect(res.headers.get("access-control-allow-headers")).toBe("content-type, x-install-id, x-turnstile-token");
    expect(res.headers.get("access-control-max-age")).toBe("86400");
    expect(res.headers.get("vary")).toBe("Origin");
  });
  it("403 forbidden for other origins, without CORS headers", async () => {
    for (const res of [await preflight("https://evil.test"), await post(base, { origin: "https://evil.test", "x-turnstile-token": "t" })]) {
      expect(res.status).toBe(403);
      expect(await errCode(res)).toBe("forbidden");
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });
  it("adds ACAO to errors for an allowed origin and exposes Retry-After", async () => {
    const res = await post({ ...base, kind: "bogus" }, { origin: ORIGIN });
    expect(res.status).toBe(400);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-expose-headers")).toBe("Retry-After");
    const shot = await exports.default.fetch(`https://api.test/v1/reports/${crypto.randomUUID()}/screenshot`, { method: "OPTIONS", headers: { origin: ORIGIN } });
    expect(shot.status).toBe(204);
  });
  it("treats an empty Origin as not allowed, and trims the list", async () => {
    const call = (allowed: string, origin: string) =>
      worker.fetch(new Request("https://api.test/v1/reports", { method: "OPTIONS", headers: { origin } }), { ...env, ALLOWED_ORIGINS: allowed } as never, ctx);
    expect((await call("", "")).status).toBe(403);
    expect((await call("a, ,b", "")).status).toBe(403);
    expect((await call("https://a.test, ,https://b.test", "https://a.test")).status).toBe(204);
    expect((await call("https://a.test, ,https://b.test", "https://b.test")).status).toBe(204);
    expect((await call("https://a.test", "https://c.test")).status).toBe(403);
  });
  it("lets the screenshot PUT through from an allowed origin without a token", async () => {
    const id = ((await (await post()).json()) as { id: string }).id;
    const put = (origin: string) =>
      exports.default.fetch(`https://api.test/v1/reports/${id}/screenshot`, {
        method: "PUT",
        headers: { origin, "content-type": "image/jpeg", "x-install-id": INSTALL },
        body: new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0x11, 0xff, 0xd9]),
      });
    expect((await put("https://evil.test")).status).toBe(403);
    const ok = await put(ORIGIN);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  });
  it("leaves requests without Origin unchanged", async () => {
    const res = await post();
    expect(res.status).toBe(201);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("Turnstile", () => {
  const siteverify = (result: unknown) => vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(result));
  it("requires a token for browser requests", async () => {
    const res = await post(base, { origin: ORIGIN });
    expect(res.status).toBe(403);
    expect(await errCode(res)).toBe("turnstile_failed");
    expect(await rateKeys()).toEqual([]);
  });
  it("accepts a valid token and sends secret, token and ip to siteverify", async () => {
    const spy = siteverify({ success: true });
    const res = await post(base, { origin: ORIGIN, "x-turnstile-token": "tok", ...withIp("203.0.113.5") });
    expect(res.status).toBe(201);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const form = init.body as URLSearchParams;
    expect(form.get("secret")).toBe("test-secret");
    expect(form.get("response")).toBe("tok");
    expect(form.get("remoteip")).toBe("203.0.113.5");
  });
  it("403 when siteverify says no, or the network fails", async () => {
    siteverify({ success: false });
    expect((await post(base, { origin: ORIGIN, "x-turnstile-token": "tok" })).status).toBe(403);
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("net"));
    const res = await post(base, { origin: ORIGIN, "x-turnstile-token": "tok" });
    expect(res.status).toBe(403);
    expect(await errCode(res)).toBe("turnstile_failed");
  });
  it("fails loudly (500) when TURNSTILE_SECRET is missing", async () => {
    const res = await worker.fetch(
      new Request("https://api.test/v1/reports", { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json", "x-turnstile-token": "t" }, body: JSON.stringify(base) }),
      { ...env, TURNSTILE_SECRET: undefined } as never,
      ctx,
    );
    expect(res.status).toBe(500);
  });
  it("needs no token without Origin (the app)", async () => {
    expect((await post()).status).toBe(201);
  });
});
