export interface Env {
  DB: D1Database;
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

async function createReport(request: Request, env: Env): Promise<Response> {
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
      return json(201, { id, code });
    } catch (e) {
      if (!(e instanceof Error && /UNIQUE.*report\.code/i.test(e.message))) throw e;
    }
  }
  throw new Error("code_collision");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const { pathname } = new URL(request.url);
      if (pathname !== "/v1/reports") throw new HttpError(404, "not_found", "not found");
      if (request.method !== "POST") throw new HttpError(405, "method_not_allowed", "method not allowed");
      return await createReport(request, env);
    } catch (e) {
      if (e instanceof HttpError) {
        const res = json(e.status, { error: { code: e.code, message: e.message } });
        if (e.status === 405) res.headers.set("Allow", "POST");
        return res;
      }
      // Never log request data: the error name only.
      console.error("internal error:", e instanceof Error ? e.name : "unknown");
      return json(500, { error: { code: "internal", message: "internal error" } });
    }
  },
} satisfies ExportedHandler<Env>;
