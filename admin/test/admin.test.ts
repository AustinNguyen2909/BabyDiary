import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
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
  await env.DB.exec("DELETE FROM report_note; DELETE FROM report; DELETE FROM config");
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

const resend = (status: number) => vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}", { status }));
afterEach(() => vi.restoreAllMocks());
const KEY = "2b1f6c0e-3c1a-4f5e-9a57-0a1b2c3d4e5f";
const noteCount = async (dir: string) => (await env.DB.prepare("SELECT COUNT(*) AS c FROM report_note WHERE direction = ?").bind(dir).first<{ c: number }>())!.c;

describe("reply by email", () => {
  it("previews the exact email, escaped", async () => {
    const r = await seed({ email: "u@example.com" });
    const res = await post(`/r/${r.code}/reply/preview`, { text: "Hi <b>there</b>" });
    const t = await res.text();
    expect(t).toContain("u@example.com");
    expect(t).toContain(`Re: your BabyDiary report ${r.code}`);
    expect(t).toContain("support@example.test");
    expect(t).toContain("Hi &#60;b&#62;there&#60;/b&#62;");
    expect(await (await get(`/r/${r.code}`)).text()).toContain("Reply by email");
  });
  it("sends through Resend and adds an out note", async () => {
    const r = await seed({ email: "u@example.com" });
    const spy = resend(200);
    const res = await post(`/r/${r.code}/reply/send`, { text: "Thanks", key: KEY, to: "evil@x.test" });
    expect(res.status).toBe(303);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_test", "Idempotency-Key": KEY });
    expect(JSON.parse(init.body as string)).toEqual({ from: "BabyDiary <support@example.test>", to: ["u@example.com"], subject: `Re: your BabyDiary report ${r.code}`, text: "Thanks" });
    expect(await noteCount("out")).toBe(1);
    // A resubmitted form (same key) adds no second note.
    expect((await post(`/r/${r.code}/reply/send`, { text: "Thanks", key: KEY })).status).toBe(303);
    expect(await noteCount("out")).toBe(1);
  });
  it("shows an error and adds no note when Resend fails", async () => {
    const r = await seed({ email: "u@example.com" });
    for (const s of [422, 500]) {
      resend(s);
      const res = await post(`/r/${r.code}/reply/send`, { text: "Keep me", key: KEY });
      expect(res.status).toBe(502);
      const t = await res.text();
      expect(t).toContain(`Resend answered ${s}`);
      expect(t).toContain("Keep me");
    }
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("net"));
    expect((await post(`/r/${r.code}/reply/send`, { text: "x", key: KEY })).status).toBe(502);
    expect(await noteCount("out")).toBe(0);
  });
  it("says the email was sent when only the note save fails", async () => {
    const r = await seed({ email: "u@example.com" });
    resend(200);
    const failingDb = {
      prepare: (sql: string) => {
        if (sql.startsWith("INSERT INTO report_note")) return { bind: () => ({ run: () => Promise.reject(new Error("d1")) }) };
        return env.DB.prepare(sql);
      },
    };
    const req = new Request(BASE + `/r/${r.code}/reply/send`, {
      method: "POST",
      headers: { origin: BASE, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ text: "Keep me", key: KEY }),
    });
    const res = await worker.fetch(req, { ...env, DB: failingDb } as unknown as Env);
    expect(res.status).toBe(500);
    const t = await res.text();
    expect(t).toContain("Do not send it again");
    expect(t).toContain("Keep me");
  });
  it("400 without an email, and when not configured", async () => {
    const none = await seed();
    expect((await post(`/r/${none.code}/reply/preview`, { text: "x" })).status).toBe(400);
    const r = await seed({ email: "u@example.com" });
    const req = (path: string) =>
      new Request(BASE + path, { method: "POST", headers: { Origin: BASE }, body: new URLSearchParams({ text: "x", key: KEY }) });
    const bare = { ...env, FROM_EMAIL: undefined } as unknown as Env;
    const res = await worker.fetch(req(`/r/${r.code}/reply/send`), bare);
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Email not configured");
    expect(await (await worker.fetch(new Request(BASE + `/r/${r.code}`), bare)).text()).toContain("Email not configured");
  });
});

describe("health and config pages", () => {
  it("health links use FIREBASE_PROJECT", async () => {
    const withProject = await worker.fetch(new Request(BASE + "/health"), { ...env, FIREBASE_PROJECT: "bd-prod" } as unknown as Env);
    const t = await withProject.text();
    expect(t).toContain("https://console.firebase.google.com/project/bd-prod/crashlytics");
    expect(t).toContain('rel="noreferrer"');
    const noProject = await worker.fetch(new Request(BASE + "/health"), { ...env, FIREBASE_PROJECT: "" } as unknown as Env);
    expect(await noProject.text()).toContain('href="https://console.firebase.google.com/"');
  });
  const form = { min_ios: "1.3.0", min_android: "1.0.0", update_en: "Please update", update_vi: "", ann_en: "", flags: "newHome=true" };
  it("previews per platform and rejects bad input", async () => {
    const t = await (await post("/config/preview", form)).text();
    expect(t).toContain("&#34;minVersion&#34;: &#34;1.3.0&#34;");
    expect(t).toContain("Please update");
    expect((await post("/config/preview", { ...form, min_ios: "x" })).status).toBe(400);
    expect((await post("/config/preview", { ...form, flags: "Bad=true" })).status).toBe(400);
  });
  it("saves and shows the new values", async () => {
    const preview = await (await post("/config/preview", form)).text();
    const data = preview.match(/name="data" value="([^"]*)"/)![1].replaceAll("&#34;", '"');
    const res = await post("/config/save", { data });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/config?saved=1");
    const t = await (await get("/config?saved=1")).text();
    expect(t).toContain('value="1.3.0"');
    expect(t).toContain("Please update");
    expect(t).toContain("newHome=true");
    expect(t).toContain("Saved.");
    expect((await post("/config/save", { data: "{" })).status).toBe(400);
  });
});

describe("screenshot", () => {
  it("serves the image with nosniff and shows it on the report page", async () => {
    const r = await seed();
    expect(await (await get(`/r/${r.code}`)).text()).not.toContain("<img");
    expect((await get(`/r/${r.code}/screenshot`)).status).toBe(404);
    expect((await post(`/r/${r.code}/screenshot`, {})).status).toBe(404);
    const k = `screenshots/id${n}/x.png`;
    await env.SCREENSHOTS.put(k, new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "image/png" } });
    await env.DB.prepare("UPDATE report SET screenshot_key = ? WHERE code = ?").bind(k, r.code).run();
    const res = await get(`/r/${r.code}/screenshot`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await (await get(`/r/${r.code}`)).text()).toContain(`<img class="shot" src="/r/${r.code}/screenshot"`);
    await env.SCREENSHOTS.put(k, "<html>", { httpMetadata: { contentType: "text/html" } });
    expect((await get(`/r/${r.code}/screenshot`)).status).toBe(404);
  });
});

describe("delete", () => {
  it("needs the code typed, then removes the report, notes and screenshot, and frees its duplicates", async () => {
    const r = await seed({ email: "a@b.co" });
    const id = `id${n}`;
    const key = `screenshots/${id}/x.png`;
    await env.SCREENSHOTS.put(key, new Uint8Array([1]), { httpMetadata: { contentType: "image/png" } });
    await env.DB.prepare("UPDATE report SET screenshot_key = ? WHERE id = ?").bind(key, id).run();
    await post(`/r/${r.code}/notes`, { text: "note" });
    const dup = await seed();
    await post(`/r/${dup.code}/duplicate`, { of: r.code! });

    expect((await post(`/r/${r.code}/delete`, { confirm: dup.code! })).status).toBe(400);
    expect((await get(`/r/${r.code}`)).status).toBe(200);
    expect(await env.SCREENSHOTS.head(key)).not.toBeNull();

    const res = await post(`/r/${r.code}/delete`, { confirm: ` ${r.code!.toLowerCase()} ` });
    expect([res.status, res.headers.get("location")]).toEqual([303, "/"]);
    expect((await get(`/r/${r.code}`)).status).toBe(404);
    expect(await env.SCREENSHOTS.head(key)).toBeNull();
    expect((await env.DB.prepare("SELECT COUNT(*) AS c FROM report_note WHERE report_id = ?").bind(id).first<{ c: number }>())!.c).toBe(0);
    expect(await env.DB.prepare("SELECT status, duplicate_of FROM report WHERE code = ?").bind(dup.code).first()).toEqual({ status: "new", duplicate_of: null });
    expect((await post(`/r/${r.code}/delete`, { confirm: r.code! })).status).toBe(404);
  });
});
