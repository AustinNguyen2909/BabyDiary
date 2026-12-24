import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import worker from "../src/index";
import { afterEach, describe, expect, it, vi } from "vitest";

const INSTALL = "2b1f6c0e-3c1a-4f5e-9a57-0a1b2c3d4e5f";
const valid = {
  kind: "problem", title: "SECRET-TITLE", body: "SECRET-BODY", email: "user@private.example", installId: INSTALL,
  device: { app: "1.2.0", os: "ios" },
};

async function post(extra: Record<string, unknown>, body: unknown = valid) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request("https://api.test/v1/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    { ...env, ...extra } as never,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

describe("owner alert", () => {
  afterEach(() => vi.restoreAllMocks());
  it("sends one alert without user text or email", async () => {
    const send = vi.fn().mockResolvedValue({});
    const res = await post({ EMAIL: { send }, OWNER_EMAIL: "owner@example.com" });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(send).toHaveBeenCalledOnce();
    const m = send.mock.calls[0][0];
    expect(m).toMatchObject({ from: "support@ttl-apps.com", to: "owner@example.com", subject: "[Colly] New bug report" });
    expect(m.text).toContain(code);
    expect(m.text).toContain("1.2.0");
    expect(m.text).not.toMatch(/SECRET|private\.example/);
  });

  it("uses the feature subject", async () => {
    const send = vi.fn().mockResolvedValue({});
    await post({ EMAIL: { send }, OWNER_EMAIL: "owner@example.com" }, { ...valid, kind: "feature" });
    expect(send.mock.calls[0][0].subject).toBe("[Colly] New feature request");
  });

  it("skips when OWNER_EMAIL is unset", async () => {
    const send = vi.fn();
    expect((await post({ EMAIL: { send }, OWNER_EMAIL: undefined })).status).toBe(201);
    expect(send).not.toHaveBeenCalled();
  });

  it("does not send for a rejected request", async () => {
    const send = vi.fn();
    const res = await post({ EMAIL: { send }, OWNER_EMAIL: "owner@example.com" }, { ...valid, kind: "nope" });
    expect(res.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("does not send when rate limited", async () => {
    const send = vi.fn().mockResolvedValue({});
    const extra = { EMAIL: { send }, OWNER_EMAIL: "owner@example.com" };
    let last = 201;
    for (let i = 0; i < 20 && last === 201; i++) last = (await post(extra)).status;
    expect(last).toBe(429);
    const before = send.mock.calls.length;
    await post(extra);
    expect(send.mock.calls.length).toBe(before);
  });

  it("a throwing binding keeps the 201", async () => {
    const send = vi.fn().mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post({ EMAIL: { send }, OWNER_EMAIL: "owner@example.com" })).status).toBe(201);
    expect(send).toHaveBeenCalledOnce();
  });
});
