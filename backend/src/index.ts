import { buildConfig, type Platform } from "./config";
import { countReport } from "./rate";
import { ImageError, stripMetadata, type ImageType } from "./strip";

export interface Env {
  DB: D1Database;
  SCREENSHOTS: R2Bucket;
  ALLOWED_ORIGINS: string;
  // Secrets (.dev.vars locally); a missing one fails loudly when used.
  RATE_SALT?: string;
  TURNSTILE_SECRET?: string;
  OWNER_EMAIL?: string;
  // Email Sending binding (wrangler.jsonc); optional so a deploy without it still works.
  EMAIL?: SendEmail;
}

// Max fields in 4-byte UTF-8 (emoji) are ~17 KB, so 32 KB leaves room for JSON escaping.
const MAX_BODY_BYTES = 32 * 1024;
const KINDS = ["problem", "feature"];
const TOP_KEYS = ["kind", "title", "body", "steps", "email", "device", "installId"];
const DEVICE_TEXT_KEYS = ["app", "build", "os", "osVersion", "model", "lang", "theme"];
// Counts only, so no text (e.g. a baby name) can ride in them.
const DEVICE_COUNT_KEYS = ["babies", "entries"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// No 0/O/1/I/L.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

const invalid = (message: string) => new HttpError(400, "invalid", message);

function json(status: number, data: unknown): Response {
  return Response.json(data, { status });
}

/** Length in characters (code points), so emoji and CJK count as one. */
const len = (s: string) => [...s].length;

function text(o: Record<string, unknown>, key: string, min: number, max: number): string | null {
  const v = o[key];
  if (v === undefined || v === null) {
    if (min > 0) throw invalid(`${key} is required`);
    return null;
  }
  if (typeof v !== "string") throw invalid(`${key} must be a string`);
  const t = v.trim();
  if (len(t) < min || len(t) > max) throw invalid(`${key} must be ${min}-${max} characters`);
  return t === "" ? null : t;
}

function parseReport(raw: unknown) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw invalid("body must be a JSON object");
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!TOP_KEYS.includes(k)) throw invalid(`unknown field: ${k}`);

  if (typeof o.kind !== "string" || !KINDS.includes(o.kind)) throw invalid("kind must be problem or feature");
  const title = text(o, "title", 1, 120)!;
  const body = text(o, "body", 1, 2000)!;
  const steps = text(o, "steps", 0, 2000);
  const email = text(o, "email", 0, 254);
  if (email !== null && !EMAIL.test(email)) throw invalid("email is not valid");
  if (typeof o.installId !== "string" || !UUID.test(o.installId)) throw invalid("installId must be a UUID");

  let device: Record<string, string | number> | null = null;
  if (o.device !== undefined && o.device !== null) {
    if (typeof o.device !== "object" || Array.isArray(o.device)) throw invalid("device must be an object");
    device = {};
    for (const [k, v] of Object.entries(o.device)) {
      if (DEVICE_TEXT_KEYS.includes(k)) {
        if (typeof v !== "string" || len(v) > 100) throw invalid(`device.${k} must be a string of at most 100 characters`);
      } else if (DEVICE_COUNT_KEYS.includes(k)) {
        if (!Number.isInteger(v) || (v as number) < 0) throw invalid(`device.${k} must be a whole number`);
      } else throw invalid(`unknown device field: ${k}`);
      device[k] = v as string | number;
    }
  }
  return { kind: o.kind, title, body, steps, email, device, installId: o.installId };
}

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  // Tiny modulo bias is irrelevant for a support code.
  return "BD-" + Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

async function verifyTurnstile(request: Request, env: Env): Promise<void> {
  if (!env.TURNSTILE_SECRET) throw new Error("TURNSTILE_SECRET is not set");
  const fail = () => new HttpError(403, "turnstile_failed", "bot check failed");
  const token = request.headers.get("x-turnstile-token");
  if (!token) throw fail();
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    if (((await res.json()) as { success?: unknown }).success !== true) throw fail();
  } catch (e) {
    throw e instanceof HttpError ? e : fail();
  }
}

const ALERT_FROM = "support@ttl-apps.com";

/** Owner alert for a new report. No user text and no user email, by design. */
async function alertOwner(env: Env, r: { id: string; code: string; kind: string; app: string | null; os: string | null; createdAt: string }) {
  const to = env.OWNER_EMAIL?.trim();
  if (!env.EMAIL || !to) return;
  const what = r.kind === "problem" ? "bug report" : "feature request";
  try {
    await env.EMAIL.send({
      from: ALERT_FROM,
      to,
      subject: `[Colly] New ${what}`,
      text: [
        `Code: ${r.code}`,
        `Id: ${r.id}`,
        `Kind: ${r.kind}`,
        `Platform: ${r.os || "unknown"}`,
        `App version: ${r.app || "unknown"}`,
        `Created (UTC): ${r.createdAt}`,
        "",
        "Open the admin portal (npm run dev in admin/) to read it.",
      ].join("\n"),
    });
  } catch (e) {
    console.error("owner alert failed:", e instanceof Error ? e.name : "unknown");
  }
}

async function createReport(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    throw invalid("content-type must be application/json");
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, "too_large", "request body too large");
  // shortcut: the body is read fully before the byte check when content-length is absent; fine at 16 KB scale on Workers.
  const textBody = await request.text();
  if (new TextEncoder().encode(textBody).length > MAX_BODY_BYTES) throw new HttpError(413, "too_large", "request body too large");

  let raw: unknown;
  try {
    raw = JSON.parse(textBody);
  } catch {
    throw invalid("body is not valid JSON");
  }
  const r = parseReport(raw);

  // Browser requests (they carry an Origin) must pass Turnstile; the app sends no Origin and no token.
  if (request.headers.get("origin") !== null) await verifyTurnstile(request, env);
  const retry = await countReport(env.DB, env.RATE_SALT, r.installId, request.headers.get("cf-connecting-ip"));
  if (retry !== null) throw new HttpError(429, "rate_limited", "too many reports, try again later", { "Retry-After": String(retry) });

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    try {
      await env.DB.prepare(
        `INSERT INTO report (id, code, kind, title, body, steps, email, device_json, install_id,
                             app_version, os, lang, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id, code, r.kind, r.title, r.body, r.steps, r.email,
          r.device ? JSON.stringify(r.device) : null, r.installId,
          str(r.device?.app), str(r.device?.os), str(r.device?.lang), now, now,
        )
        .run();
      ctx.waitUntil(alertOwner(env, { id, code, kind: r.kind, app: str(r.device?.app), os: str(r.device?.os), createdAt: now }));
      return json(201, { id, code });
    } catch (e) {
      if (!(e instanceof Error && /UNIQUE.*report\.code/i.test(e.message))) throw e;
    }
  }
  throw new Error("code_collision");
}

const MAX_IMAGE_BYTES = 1024 * 1024;
const IMAGE_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const HOUR_MS = 60 * 60 * 1000;

async function uploadScreenshot(request: Request, env: Env, reportId: string): Promise<Response> {
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!UUID.test(reportId)) throw invalid("report id must be a UUID");
  if (!Object.hasOwn(IMAGE_EXT, type)) throw invalid("content-type must be image/jpeg, image/png or image/webp");
  const installId = request.headers.get("x-install-id") ?? "";
  if (!UUID.test(installId)) throw invalid("X-Install-Id must be a UUID");
  const tooLarge = () => new HttpError(413, "too_large", "image too large");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) throw tooLarge();
  // shortcut: the body is read fully before the byte check when content-length is absent; fine at 1 MB on Workers.
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length === 0) throw invalid("empty body");
  if (bytes.length > MAX_IMAGE_BYTES) throw tooLarge();
  let clean: Uint8Array;
  try {
    clean = stripMetadata(type as ImageType, bytes);
  } catch (e) {
    if (e instanceof ImageError) throw invalid("body is not a valid image of the declared type");
    throw e;
  }

  const r = await env.DB.prepare("SELECT install_id, screenshot_key, created_at FROM report WHERE id = ?")
    .bind(reportId)
    .first<{ install_id: string; screenshot_key: string | null; created_at: string }>();
  // Same answer for unknown id and wrong install id, so ids cannot be probed.
  if (!r || r.install_id !== installId) throw new HttpError(404, "not_found", "not found");
  if (Date.now() - Date.parse(r.created_at) > HOUR_MS) throw new HttpError(409, "conflict", "upload window closed");
  if (r.screenshot_key) throw new HttpError(409, "conflict", "screenshot already uploaded");

  // Unique key so two racing uploads cannot overwrite each other.
  const key = `screenshots/${reportId}/${crypto.randomUUID()}.${IMAGE_EXT[type]}`;
  await env.SCREENSHOTS.put(key, clean, { httpMetadata: { contentType: type } });
  let changes = 0;
  try {
    const res = await env.DB.prepare("UPDATE report SET screenshot_key = ?, updated_at = ? WHERE id = ? AND screenshot_key IS NULL")
      .bind(key, new Date().toISOString(), reportId)
      .run();
    changes = res.meta.changes;
  } catch (e) {
    await env.SCREENSHOTS.delete(key).catch(() => {}); // no orphaned image
    throw e;
  }
  if (!changes) {
    await env.SCREENSHOTS.delete(key);
    throw new HttpError(409, "conflict", "screenshot already uploaded");
  }
  return new Response(null, { status: 204 });
}

const CORS_HEADERS = "content-type, x-install-id, x-turnstile-token";

async function getConfig(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // GET only: the app never sends HEAD, and a HEAD answer must not carry the cached body.
  if (request.method !== "GET") throw new HttpError(405, "method_not_allowed", "method not allowed", { Allow: "GET" });
  const q = new URL(request.url).searchParams;
  const platform = q.get("platform");
  if (platform !== "ios" && platform !== "android") throw invalid("platform must be ios or android");
  const version = q.get("version");
  if (version !== null && !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)) throw invalid("version must look like 1.2.3");

  // Key is only the platform, so `version` does not fragment the cache.
  // The Cache API does nothing on *.workers.dev; it starts working on the custom domain.
  const cache = (globalThis as unknown as { caches: { default: Cache } }).caches.default;
  const key = new Request(new URL(`/v1/config?platform=${platform}`, request.url));
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, hit);
  const rows = (await env.DB.prepare("SELECT key, value_json FROM config").all<{ key: string; value_json: string }>()).results;
  const res = json(200, buildConfig(rows, platform as Platform));
  res.headers.set("Cache-Control", "public, max-age=300");
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

async function handle(request: Request, env: Env, ctx: ExecutionContext, corsOrigin: string | null): Promise<Response> {
  try {
    const { pathname } = new URL(request.url);
    const shot = pathname.match(/^\/v1\/reports\/([^/]+)\/screenshot$/);
    if (pathname !== "/v1/reports" && pathname !== "/v1/config" && !shot) throw new HttpError(404, "not_found", "not found");
    // Browsers from other origins are refused outright; no Origin (the app) is unchanged.
    if (request.headers.get("origin") !== null && corsOrigin === null) throw new HttpError(403, "forbidden", "origin not allowed");
    if (pathname === "/v1/config") return await getConfig(request, env, ctx);
    if (request.method === "OPTIONS" && corsOrigin !== null) {
      return new Response(null, {
        status: 204,
        headers: { "Access-Control-Allow-Methods": "POST, PUT", "Access-Control-Allow-Headers": CORS_HEADERS, "Access-Control-Max-Age": "86400" },
      });
    }
    const allowed = shot ? "PUT" : "POST";
    if (request.method !== allowed) throw new HttpError(405, "method_not_allowed", "method not allowed", { Allow: allowed });
    return shot ? await uploadScreenshot(request, env, shot[1]) : await createReport(request, env, ctx);
  } catch (e) {
    if (e instanceof HttpError) {
      const res = json(e.status, { error: { code: e.code, message: e.message } });
      for (const [k, v] of Object.entries(e.headers)) res.headers.set(k, v);
      return res;
    }
    // Never log request data: the error name only.
    console.error("internal error:", e instanceof Error ? e.name : "unknown");
    return json(500, { error: { code: "internal", message: "internal error" } });
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const origin = request.headers.get("origin");
    const allowedOrigins = env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean);
    const corsOrigin = origin && allowedOrigins.includes(origin) ? origin : null;
    const res = await handle(request, env, ctx, corsOrigin);
    if (corsOrigin !== null) {
      res.headers.set("Access-Control-Allow-Origin", corsOrigin);
      res.headers.set("Vary", "Origin");
      res.headers.set("Access-Control-Expose-Headers", "Retry-After");
    }
    return res;
  },
} satisfies ExportedHandler<Env>;
