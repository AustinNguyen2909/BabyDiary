import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { formatDate, relativeTime } from "../src/dates";
import { html, raw } from "../src/html";

const BASE = "http://127.0.0.1:8788";
const get = (path: string, init: RequestInit = {}) => exports.default.fetch(BASE + path, init);
const post = (path: string, data: Record<string, string>, origin: string | null = BASE) =>
  exports.default.fetch(BASE + path, {
    method: "POST",
    headers: { ...(origin ? { Origin: origin } : {}), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(data),
    redirect: "manual",
  });

let n = 0;
async function seed(o: Record<string, string | null> = {}) {
  n++;
  const r = { code: `BD-T${n}`, kind: "problem", title: `Title ${n}`, body: "Body", email: null, app_version: "1.0.0", os: "ios", lang: "en", status: "new", created_at: new Date(Date.now() - n * 1000).toISOString(), ...o };
  await env.DB.prepare(
    `INSERT INTO report (id, code, kind, title, body, email, install_id, app_version, os, lang, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'i', ?, ?, ?, ?, ?, ?)`,
  ).bind(`id${n}`, r.code, r.kind, r.title, r.body, r.email, r.app_version, r.os, r.lang, r.status, r.created_at, r.created_at).run();
  return r;
}
beforeEach(async () => {
  await env.DB.exec("DELETE FROM report_note; DELETE FROM report");
});

describe("html", () => {
  it("escapes values, keeps nested html and arrays", () => {
    const s = html`<p>${"<script>&\"'"}</p>${[html`<b>${"<i>"}</b>`, raw("<hr>")]}`;
    expect(s.value).toBe("<p>&#60;script&#62;&#38;&#34;&#39;</p><b>&#60;i&#62;</b><hr>");
  });
});

describe("dates", () => {
  it("formats in the zone", () => expect(formatDate("2026-12-19T07:05:00.000Z", "Asia/Ho_Chi_Minh")).toBe("2026-12-19 14:05"));
  it("relative", () => {
    const now = Date.parse("2026-12-19T12:00:00Z");
    expect(relativeTime("2026-12-19T11:55:00Z", now)).toBe("5 min ago");
    expect(relativeTime("2026-12-19T09:00:00Z", now)).toBe("3 h ago");
    expect(relativeTime("2026-12-17T12:00:00Z", now)).toBe("2 d ago");
  });
});

describe("guards", () => {
  it("rejects a foreign Host", async () => {
    expect((await exports.default.fetch("http://evil.test:8788/")).status).toBe(403);
    expect((await get("/")).status).toBe(200);
  });
  it("rejects POST without or with foreign Origin", async () => {
    const r = await seed();
    expect((await post(`/r/${r.code}/notes`, { text: "x" }, null)).status).toBe(403);
    expect((await post(`/r/${r.code}/notes`, { text: "x" }, "http://evil.test")).status).toBe(403);
  });
  it("sets CSP and referrer policy", async () => {
    const res = await get("/");
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  });
});

describe("inbox", () => {
  it("shows new and triaged by default, all on request", async () => {
    await seed({ title: "NewOne" });
    await seed({ title: "TriagedOne", status: "triaged" });
    await seed({ title: "FixedOne", status: "fixed" });
    const def = await (await get("/")).text();
    expect(def).toContain("NewOne");
    expect(def).toContain("TriagedOne");
    expect(def).not.toContain("FixedOne");
    expect(await (await get("/?status=all")).text()).toContain("FixedOne");
    expect(await (await get("/?status=fixed")).text()).not.toContain("NewOne");
  });
  it("filters kind, email, search with escaped wildcards", async () => {
    await seed({ title: "ProblemA" });
    await seed({ title: "FeatureB", kind: "feature", email: "a@b.co" });
    await seed({ title: "100% sure" });
    await seed({ title: "1000 sure" });
    const kind = await (await get("/?kind=feature")).text();
    expect(kind).toContain("FeatureB");
    expect(kind).not.toContain("ProblemA");
    const email = await (await get("/?has_email=1")).text();
    expect(email).toContain("FeatureB");
    expect(email).not.toContain("ProblemA");
    expect(email).not.toContain("a@b.co");
    const q = await (await get("/?q=" + encodeURIComponent("100%"))).text();
    expect(q).toContain("100% sure");
    expect(q).not.toContain("1000 sure");
  });
  it("shows an empty state", async () => expect(await (await get("/")).text()).toContain("No reports match."));
});

describe("report page", () => {
  it("escapes title and body, masks email", async () => {
    const r = await seed({ title: "<script>alert(1)</script>", body: "<script>x</script>", email: "alice@example.com" });
    const text = await (await get(`/r/${r.code}`)).text();
    expect(text).not.toContain("<script>");
    expect(text).toContain("a•••@example.com");
  });
  it("updates status, priority and fixed_in", async () => {
    const r = await seed();
    const res = await post(`/r/${r.code}/status`, { status: "fixed", priority: "high", fixed_in: "1.2.0" });
    expect(res.status).toBe(303);
    const row = await env.DB.prepare("SELECT status, priority, fixed_in FROM report WHERE code = ?").bind(r.code).first();
    expect(row).toEqual({ status: "fixed", priority: "high", fixed_in: "1.2.0" });
  });
  it("rejects a bad status or priority", async () => {
    const r = await seed();
    expect((await post(`/r/${r.code}/status`, { status: "bogus", priority: "" })).status).toBe(400);
    expect((await post(`/r/${r.code}/status`, { status: "new", priority: "urgent" })).status).toBe(400);
  });
  it("adds a note and validates it", async () => {
    const r = await seed();
    expect((await post(`/r/${r.code}/notes`, { text: "  call back <b> " })).status).toBe(303);
    expect((await post(`/r/${r.code}/notes`, { text: "  " })).status).toBe(400);
    const text = await (await get(`/r/${r.code}`)).text();
    expect(text).toContain("call back &#60;b&#62;");
    expect(text).toContain("Internal");
  });
  it("404 for unknown code", async () => {
    expect((await get("/r/BD-NOPE")).status).toBe(404);
    expect((await post("/r/BD-NOPE/status", { status: "new" })).status).toBe(404);
    expect((await get("/nope")).status).toBe(404);
  });
});

const row = (code: string) => env.DB.prepare("SELECT status, duplicate_of FROM report WHERE code = ?").bind(code).first<{ status: string; duplicate_of: string | null }>();

describe("duplicates", () => {
  it("marks, follows to the root and re-points children", async () => {
    const root = await seed();
    const mid = await seed();
    const child = await seed();
    const me = await seed();
    await post(`/r/${mid.code}/duplicate`, { of: root.code });
    await post(`/r/${child.code}/duplicate`, { of: mid.code });
    expect((await row(child.code))!.duplicate_of).toBe("id" + (n - 3 - 0)); // root id
    // mid becomes a duplicate of me's original chain: mark `root` as duplicate of `me`; children follow.
    expect((await post(`/r/${root.code}/duplicate`, { of: ` ${me.code.toLowerCase()} ` })).status).toBe(303);
    expect((await row(root.code))!.status).toBe("duplicate");
    expect((await row(mid.code))!.duplicate_of).toBe("id" + n);
    expect((await row(child.code))!.duplicate_of).toBe("id" + n);
    const page = await (await get(`/r/${me.code}`)).text();
    expect(page).toContain("3 duplicates");
    expect(await (await get(`/r/${root.code}`)).text()).toContain("Marked duplicate of " + me.code);
  });
  it("rejects self, unknown, other kind, and a loop", async () => {
    const a = await seed();
    const b = await seed({ kind: "feature" });
    expect((await post(`/r/${a.code}/duplicate`, { of: a.code })).status).toBe(400);
    expect((await post(`/r/${a.code}/duplicate`, { of: "BD-NOPE" })).status).toBe(400);
    expect((await post(`/r/${a.code}/duplicate`, { of: b.code })).status).toBe(400);
    const c = await seed();
    await post(`/r/${c.code}/duplicate`, { of: a.code });
    expect((await post(`/r/${a.code}/duplicate`, { of: c.code })).status).toBe(400);
  });
  it("status form: leaving duplicate clears it, entering it is a 400", async () => {
    const a = await seed();
    const b = await seed();
    expect((await post(`/r/${b.code}/status`, { status: "duplicate", priority: "" })).status).toBe(400);
    await post(`/r/${b.code}/duplicate`, { of: a.code });
    expect((await post(`/r/${b.code}/status`, { status: "duplicate", priority: "low" })).status).toBe(303);
    expect((await row(b.code))!.duplicate_of).not.toBeNull();
    await post(`/r/${b.code}/status`, { status: "triaged", priority: "" });
    expect(await row(b.code)).toEqual({ status: "triaged", duplicate_of: null });
  });
});

describe("bugs and features", () => {
  it("groups bugs by status and sorts by priority or count", async () => {
    const low = await seed({ title: "LowBug", status: "triaged" });
    const high = await seed({ title: "HighBug", status: "triaged" });
    await env.DB.prepare("UPDATE report SET priority = 'high' WHERE code = ?").bind(high.code).run();
    await env.DB.prepare("UPDATE report SET priority = 'low' WHERE code = ?").bind(low.code).run();
    const dup = await seed({ title: "DupBug" });
    await post(`/r/${dup.code}/duplicate`, { of: low.code });
    await seed({ title: "FixedBug", status: "fixed" });
    await seed({ title: "Feat", kind: "feature" });
    const byPriority = await (await get("/bugs")).text();
    expect(byPriority.indexOf("HighBug")).toBeLessThan(byPriority.indexOf("LowBug"));
    expect(byPriority.indexOf("Triaged (")).toBeLessThan(byPriority.indexOf("Fixed ("));
    expect(byPriority).not.toContain("DupBug");
    expect(byPriority).not.toContain("Feat<");
    const byCount = await (await get("/bugs?sort=count")).text();
    expect(byCount.indexOf("LowBug")).toBeLessThan(byCount.indexOf("HighBug"));
  });
  it("lists features by asked count and hides duplicates", async () => {
    const a = await seed({ title: "FeatA", kind: "feature" });
    const b = await seed({ title: "FeatB", kind: "feature" });
    const c = await seed({ title: "FeatC", kind: "feature" });
    await post(`/r/${c.code}/duplicate`, { of: b.code });
    const text = await (await get("/features")).text();
    expect(text.indexOf("FeatB")).toBeLessThan(text.indexOf("FeatA"));
    expect(text).not.toContain("FeatC");
    expect(a.code).toBeTruthy();
  });
});
