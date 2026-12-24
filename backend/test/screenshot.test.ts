import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { hasGps, jpeg, png, webp } from "./images";

const INSTALL = "2b1f6c0e-3c1a-4f5e-9a57-0a1b2c3d4e5f";
const OTHER = "3c2f6c0e-3c1a-4f5e-9a57-0a1b2c3d4e5f";

async function newReport() {
  const res = await exports.default.fetch("https://api.test/v1/reports", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "problem", title: "T", body: "B", installId: INSTALL }),
  });
  return ((await res.json()) as { id: string }).id;
}
const put = (id: string, body: BodyInit | null, type = "image/jpeg", install: string | null = INSTALL, extra: Record<string, string> = {}) =>
  exports.default.fetch(`https://api.test/v1/reports/${id}/screenshot`, {
    method: "PUT",
    headers: { "content-type": type, ...(install ? { "x-install-id": install } : {}), ...extra },
    body,
  });
const code = async (res: Response) => ((await res.json()) as any).error.code;
const key = async (id: string) => (await env.DB.prepare("SELECT screenshot_key k FROM report WHERE id = ?").bind(id).first<{ k: string | null }>())!.k;

describe("PUT /v1/reports/:id/screenshot", () => {
  it.each([
    ["image/jpeg", jpeg, "jpg"],
    ["image/png", png, "png"],
    ["image/webp", webp, "webp"],
  ])("stores %s without metadata", async (type, make, ext) => {
    const id = await newReport();
    const res = await put(id, make(), type);
    expect(res.status).toBe(204);
    const k = (await key(id))!;
    expect(k).toMatch(new RegExp(`^screenshots/${id}/[0-9a-f-]{36}\\.${ext}$`));
    const obj = (await env.SCREENSHOTS.get(k))!;
    expect(obj.httpMetadata?.contentType).toBe(type);
    const stored = new Uint8Array(await obj.arrayBuffer());
    expect(hasGps(stored)).toBe(false);
    expect(stored.length).toBeGreaterThan(8);
    expect(stored.length).toBeLessThan(make().length);
  });
  it("404 for unknown id or wrong install id", async () => {
    const id = await newReport();
    for (const res of [await put(crypto.randomUUID(), jpeg()), await put(id, jpeg(), "image/jpeg", OTHER)]) {
      expect(res.status).toBe(404);
      expect(await code(res)).toBe("not_found");
    }
  });
  it("409 for a second upload and after one hour", async () => {
    const id = await newReport();
    expect((await put(id, jpeg())).status).toBe(204);
    const second = await put(id, jpeg());
    expect(second.status).toBe(409);
    expect(await code(second)).toBe("conflict");
    const old = await newReport();
    await env.DB.prepare("UPDATE report SET created_at = ? WHERE id = ?").bind(new Date(Date.now() - 61 * 60000).toISOString(), old).run();
    const res = await put(old, jpeg());
    expect(res.status).toBe(409);
    expect(await key(old)).toBeNull();
  });
  it("413 when declared or actual size is over 1 MiB", async () => {
    const id = await newReport();
    expect((await put(id, jpeg(), "image/jpeg", INSTALL, { "content-length": "1048577" })).status).toBe(413);
    const big = new Uint8Array(1024 * 1024 + 1);
    big.set(jpeg());
    expect((await put(id, big)).status).toBe(413);
    expect(await key(id)).toBeNull();
  });
  it("400 for bad type, mismatched type, malformed image, empty body, bad headers", async () => {
    const id = await newReport();
    expect((await put(id, jpeg(), "image/gif")).status).toBe(400);
    for (const t of ["toString", "__proto__", "valueOf"]) expect((await put(id, jpeg(), t)).status).toBe(400);
    expect((await put(id, jpeg(), "image/png")).status).toBe(400);
    expect((await put(id, jpeg().slice(0, 12))).status).toBe(400);
    expect((await put(id, new Uint8Array(0))).status).toBe(400);
    expect((await put(id, jpeg(), "image/jpeg", null)).status).toBe(400);
    expect((await put(id, jpeg(), "image/jpeg", "nope")).status).toBe(400);
    expect((await put("not-a-uuid", jpeg())).status).toBe(400);
  });
  it("accepts a type with parameters or upper case", async () => {
    expect((await put(await newReport(), jpeg(), "Image/JPEG; charset=binary")).status).toBe(204);
  });
  it("two racing uploads: one 204, one 409, one object left", async () => {
    const id = await newReport();
    const codes = (await Promise.all([put(id, jpeg()), put(id, jpeg())])).map((r) => r.status).sort();
    expect(codes).toEqual([204, 409]);
    expect((await env.SCREENSHOTS.list({ prefix: `screenshots/${id}/` })).objects.length).toBe(1);
  });
  it("405 with Allow: PUT for other methods", async () => {
    const res = await exports.default.fetch(`https://api.test/v1/reports/${crypto.randomUUID()}/screenshot`, { method: "POST" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("PUT");
  });
});
