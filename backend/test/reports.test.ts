import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const INSTALL = "2b1f6c0e-3c1a-4f5e-9a57-0a1b2c3d4e5f";
const valid = { kind: "problem", title: "Crash", body: "It crashes", installId: INSTALL };

const post = (body: unknown, init: RequestInit = {}) =>
  exports.default.fetch("https://api.test/v1/reports", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });

async function expectInvalid(body: unknown) {
  const res = await post(body);
  expect(res.status).toBe(400);
  expect(((await res.json()) as any).error.code).toBe("invalid");
}

describe("POST /v1/reports", () => {
  it("stores a valid report", async () => {
    const res = await post({
      ...valid,
      steps: " open app ",
      email: "a@b.co",
      device: { app: "1.2.0", os: "ios", lang: "vi", babies: 2, theme: "dark" },
    });
    expect(res.status).toBe(201);
    const { id, code } = (await res.json()) as { id: string; code: string };
    expect(code).toMatch(/^BD-[A-HJKMNP-Z2-9]{4}$/);
    const row = await env.DB.prepare("SELECT * FROM report WHERE id = ?").bind(id).first<any>();
    expect(row).toMatchObject({
      code, kind: "problem", title: "Crash", body: "It crashes", steps: "open app", email: "a@b.co",
      install_id: INSTALL, app_version: "1.2.0", os: "ios", lang: "vi", status: "new",
    });
    expect(JSON.parse(row.device_json)).toEqual({ app: "1.2.0", os: "ios", lang: "vi", babies: 2, theme: "dark" });
    expect(row.created_at).toBe(row.updated_at);
  });

  it("accepts a minimal report without device", async () => {
    expect((await post(valid)).status).toBe(201);
  });

  it.each([
    ["bad kind", { ...valid, kind: "other" }],
    ["missing title", { ...valid, title: undefined }],
    ["blank title", { ...valid, title: "   " }],
    ["title too long", { ...valid, title: "a".repeat(121) }],
    ["missing body", { ...valid, body: undefined }],
    ["body too long", { ...valid, body: "a".repeat(2001) }],
    ["steps too long", { ...valid, steps: "a".repeat(2001) }],
    ["steps not string", { ...valid, steps: 5 }],
    ["bad email", { ...valid, email: "nope" }],
    ["email too long", { ...valid, email: "a".repeat(250) + "@b.co" }],
    ["missing installId", { ...valid, installId: undefined }],
    ["installId not uuid", { ...valid, installId: "abc" }],
    ["unknown field", { ...valid, extra: 1 }],
    ["unknown device field", { ...valid, device: { app: "1", imei: "x" } }],
    ["non-primitive device value", { ...valid, device: { app: { a: 1 } } }],
    ["device not object", { ...valid, device: "x" }],
    ["text in a count field", { ...valid, device: { babies: "Leo" } }],
    ["negative count", { ...valid, device: { entries: -1 } }],
    ["number in a text field", { ...valid, device: { os: 17 } }],
    ["array body", [valid]],
  ])("rejects %s", async (_n, body) => expectInvalid(body));

  it("rejects bad JSON and wrong content type", async () => {
    await expectInvalid("{nope");
    const res = await post(JSON.stringify(valid), { headers: { "content-type": "text/plain" } });
    expect(res.status).toBe(400);
  });

  it("accepts a full emoji report and rejects bodies over 32 KB with 413", async () => {
    const full = { ...valid, title: "😀".repeat(120), body: "😀".repeat(2000), steps: "😀".repeat(2000) };
    expect((await post(full)).status).toBe(201);
    const res = await post({ ...valid, body: "a".repeat(40000) });
    expect(res.status).toBe(413);
    expect(((await res.json()) as any).error.code).toBe("too_large");
  });

  it("counts characters, not UTF-16 units", async () => {
    // 120 emoji = 240 UTF-16 units but 120 characters: ok. 121: too long.
    expect((await post({ ...valid, title: "😀".repeat(120) })).status).toBe(201);
    await expectInvalid({ ...valid, title: "😀".repeat(121) });
    expect((await post({ ...valid, body: "字".repeat(2000) })).status).toBe(201);
    await expectInvalid({ ...valid, body: "字".repeat(2001) });
  });

  it("returns unique codes across many reports", async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) codes.add(((await (await post({ ...valid, installId: crypto.randomUUID() })).json()) as any).code);
    expect(codes.size).toBe(20);
  });
});

describe("routing", () => {
  it("404 unknown route, including /admin", async () => {
    for (const p of ["/", "/v1/nope", "/admin"]) {
      const res = await exports.default.fetch("https://api.test" + p);
      expect(res.status).toBe(404);
      expect(((await res.json()) as any).error.code).toBe("not_found");
    }
  });
  it("405 wrong method", async () => {
    const res = await exports.default.fetch("https://api.test/v1/reports");
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });
});
