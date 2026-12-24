// Pure feedback logic (validation, payload, outbox send with back-off). No Expo imports: runs under node --test.

// Builds ship this URL forever: keep the workers.dev route alive even after moving to api.<domain>.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "https://babydiary-api.locnguyen3039.workers.dev").replace(/\/+$/, "");

export const LIMITS = { title: 120, body: 2000, steps: 2000, email: 254, deviceText: 100 } as const;
export const MAX_IMAGE_BYTES = 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;
const BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * HOUR_MS, 6 * HOUR_MS];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Kind = "problem" | "feature";
export type DeviceInfo = { app: string; build?: string; os: string; osVersion: string; model?: string; lang: string; theme: string; babies: number; entries: number };
export type Report = { kind: Kind; title: string; body: string; steps?: string; email?: string; device?: DeviceInfo; installId: string };
export type Form = { kind: Kind; title: string; body: string; steps: string; email: string };
export type FormError = "title" | "body" | "steps" | "email";

/** Code points after trim, like the server. */
export const cp = (s: string) => [...s.trim()].length;

/** Fields that are empty or too long; the same limits as the server. */
export function validate(f: Form): FormError[] {
  const bad: FormError[] = [];
  if (cp(f.title) < 1 || cp(f.title) > LIMITS.title) bad.push("title");
  if (cp(f.body) < 1 || cp(f.body) > LIMITS.body) bad.push("body");
  if (f.kind === "problem" && cp(f.steps) > LIMITS.steps) bad.push("steps");
  if (cp(f.email) > 0 && (cp(f.email) > LIMITS.email || !EMAIL.test(f.email.trim()))) bad.push("email");
  return bad;
}

/** Trimmed, empty optional fields left out, device text cut to the server limit. Unknown fields are rejected by the server, so only these. */
export function buildReport(f: Form, installId: string, device?: DeviceInfo): Report {
  const r: Report = { kind: f.kind, title: f.title.trim(), body: f.body.trim(), installId };
  if (f.kind === "problem" && cp(f.steps)) r.steps = f.steps.trim();
  if (cp(f.email)) r.email = f.email.trim();
  if (device) {
    const d: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(device)) if (v !== undefined && v !== "") d[k] = typeof v === "string" ? [...v].slice(0, LIMITS.deviceText).join("") : v;
    r.device = d as DeviceInfo;
  }
  return r;
}

/** Delay before attempt number `attempts` (1-based count of failures so far): 1 min, 5, 30, 2 h, then 6 h. */
export const backoffMs = (attempts: number) => BACKOFF_MS[Math.min(Math.max(attempts, 1), BACKOFF_MS.length) - 1];

// ---- outbox ----

type P = (string | number | null)[];
export type Db = {
  runAsync(sql: string, ...p: P): Promise<unknown>;
  getAllAsync<T>(sql: string, ...p: P): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...p: P): Promise<T | null>;
};
export type Deps = {
  db: Db;
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: any }) => Promise<{ status: number; headers: { get(n: string): string | null }; json(): Promise<any> }>;
  readFile: (path: string) => any; // body for the screenshot PUT (a File is a Blob in expo-file-system)
  deleteFile: (path: string) => void;
  now?: () => number;
};
export type OutboxRow = {
  id: number; payload: string; screenshot_path: string | null; status: "pending" | "sent" | "failed";
  attempts: number; next_attempt_at: number; report_id: string | null; code: string | null; posted_at: number | null; created_at: number;
};

export async function enqueue(db: Db, report: Report, screenshotPath: string | null, now = Date.now()): Promise<number> {
  const r = await db.getFirstAsync<{ id: number }>(
    "INSERT INTO outbox (payload, screenshot_path, next_attempt_at, created_at) VALUES (?, ?, ?, ?) RETURNING id",
    JSON.stringify(report), screenshotPath, now, now,
  );
  return r!.id;
}

export const recentReports = (db: Db) => db.getAllAsync<OutboxRow>("SELECT * FROM outbox ORDER BY id DESC LIMIT 10");

type Outcome = { kind: "ok"; res: Awaited<ReturnType<Deps["fetch"]>> } | { kind: "final" } | { kind: "retry"; afterMs: number };

async function call(d: Deps, url: string, init: Parameters<Deps["fetch"]>[1], okStatus: number): Promise<Outcome> {
  let res;
  try {
    res = await d.fetch(url, init);
  } catch {
    return { kind: "retry", afterMs: 0 }; // offline, DNS, timeout
  }
  if (res.status === okStatus) return { kind: "ok", res };
  if (res.status === 429) {
    const s = Number(res.headers.get("Retry-After"));
    return { kind: "retry", afterMs: Number.isFinite(s) && s > 0 ? s * 1000 : 0 };
  }
  return res.status >= 500 ? { kind: "retry", afterMs: 0 } : { kind: "final" };
}

async function dropScreenshot(d: Deps, row: OutboxRow) {
  if (row.screenshot_path) d.deleteFile(row.screenshot_path);
  await d.db.runAsync("UPDATE outbox SET screenshot_path = NULL WHERE id = ?", row.id);
}

async function sendOne(d: Deps, row: OutboxRow, now: number) {
  const later = (attempts: number, afterMs: number) => Math.max(backoffMs(attempts), afterMs);
  if (row.status === "pending") {
    const o = await call(d, `${API_URL}/v1/reports`, { method: "POST", headers: { "Content-Type": "application/json" }, body: row.payload }, 201);
    if (o.kind === "final") {
      await dropScreenshot(d, row);
      await d.db.runAsync("UPDATE outbox SET status = 'failed' WHERE id = ?", row.id);
      return;
    }
    if (o.kind === "retry") {
      await d.db.runAsync("UPDATE outbox SET attempts = ?, next_attempt_at = ? WHERE id = ?", row.attempts + 1, now + later(row.attempts + 1, o.afterMs), row.id);
      return;
    }
    const { id, code } = await o.res.json().catch(() => ({}));
    if (typeof id !== "string" || typeof code !== "string") {
      await d.db.runAsync("UPDATE outbox SET attempts = ?, next_attempt_at = ? WHERE id = ?", row.attempts + 1, now + later(row.attempts + 1, 0), row.id);
      return;
    }
    await d.db.runAsync("UPDATE outbox SET status = 'sent', report_id = ?, code = ?, posted_at = ?, attempts = 0, next_attempt_at = ? WHERE id = ?", id, code, now, now, row.id);
    row = { ...row, status: "sent", report_id: id, attempts: 0, posted_at: now };
  }
  if (!row.screenshot_path) return;
  if (now > (row.posted_at ?? now) + HOUR_MS) return dropScreenshot(d, row); // the server's one-hour window is closed
  const installId = (JSON.parse(row.payload) as Report).installId;
  const o = await call(d, `${API_URL}/v1/reports/${row.report_id}/screenshot`, { method: "PUT", headers: { "Content-Type": "image/jpeg", "X-Install-Id": installId }, body: d.readFile(row.screenshot_path) }, 204);
  if (o.kind === "ok" || o.kind === "final") return dropScreenshot(d, row); // 409 and other 4xx: the report stays sent, the picture is dropped
  const at = now + later(row.attempts + 1, o.afterMs);
  if (at > (row.posted_at ?? now) + HOUR_MS) return dropScreenshot(d, row); // the server's one-hour window would be closed
  await d.db.runAsync("UPDATE outbox SET attempts = ?, next_attempt_at = ? WHERE id = ?", row.attempts + 1, at, row.id);
}

let queue: Promise<void> = Promise.resolve();

/** Sends what is due. Calls run one after another (a call made during a flush still gets its own pass, so a fresh report is not skipped); never throws. */
export function flushOutbox(d: Deps): Promise<void> {
  return (queue = queue.then(() => flushNow(d)));
}

async function flushNow(d: Deps): Promise<void> {
  try {
    const now = (d.now ?? Date.now)();
    const rows = await d.db.getAllAsync<OutboxRow>(
      "SELECT * FROM outbox WHERE (status = 'pending' OR (status = 'sent' AND screenshot_path IS NOT NULL)) AND next_attempt_at <= ? ORDER BY id",
      now,
    );
    for (const row of rows) await sendOne(d, row, now).catch(() => {}); // a bad row must not block the others
  } catch {
    // db unavailable: try again at the next trigger
  }
}
