// Pure: what may leave the phone. No content, names, dates, paths or health details.
import type { Category } from "./db.ts";
import type { Kind } from "./feedback.ts";
import type { Lang } from "../i18n/index.ts";

export type SizeBucket = "<10MB" | "10-100MB" | "100MB-1GB" | ">1GB";

/** Event name -> params. Booleans are sent as 0/1 (see track in monitoring.ts). */
export type Events = {
  onboarding_done: undefined;
  entry_saved: { type: Category; has_photo: boolean; has_voice: boolean };
  baby_added: { count: number };
  export_done: { ok: boolean; size_bucket?: SizeBucket };
  restore_done: { ok: boolean };
  book_opened: undefined;
  share_card: undefined;
  search_used: undefined;
  health_log_saved: undefined; // no kind: "temperature" or "medicine" is health data
  growth_saved: undefined;
  doctor_summary_opened: undefined;
  reminder_opened: undefined;
  app_lock_on: undefined;
  feedback_sent: { kind: Kind };
  settings_language: { lang: Lang };
};

export const sizeBucket = (bytes: number): SizeBucket => (bytes < 1e7 ? "<10MB" : bytes < 1e8 ? "10-100MB" : bytes <= 1e9 ? "100MB-1GB" : ">1GB");

const SAFE = /^[A-Za-z0-9_.-]{1,40}$/;
const FRAME = /^\s*at .*(\(native\)|:\d+:\d+)\)?$/;

/** A copy of an error that is safe to send: the step, a code or name, and the stack frames. Never the message. */
export function safeError(step: string, e: unknown): Error {
  const read = (k: "code" | "name" | "message" | "stack") => {
    try {
      const v = (e as Record<string, unknown>)[k];
      return typeof v === "string" ? v : undefined;
    } catch {
      return undefined;
    }
  };
  const tag = [read("code"), read("name")].find((v) => v && SAFE.test(v));
  const message = read("message");
  const stack = read("stack");
  let frames: string[] = [];
  // Without the message we cannot tell its lines from frames, so keep none.
  if (stack !== undefined && message !== undefined) {
    const at = stack.indexOf(message);
    if (at >= 0) frames = stack.slice(at + message.length).split("\n").filter((l) => FRAME.test(l));
  }
  const out = new Error(tag ? `${step} ${tag}` : step);
  out.name = "AppError";
  out.stack = [`AppError: ${out.message}`, ...frames].join("\n");
  return out;
}

type Monitoring = Pick<typeof import("./monitoring.ts"), "track" | "reportError" | "traced">;
const off: Monitoring = { track() {}, reportError() {}, traced: (_, fn) => fn() };

/** For modules that node --test loads: monitoring.ts imports Firebase, so load it late and never fail the caller. */
export const monitoring = (): Promise<Monitoring> => import("./monitoring.ts").catch(() => off);
