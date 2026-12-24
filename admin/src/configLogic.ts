// Pure config rules: the contract GET /v1/config (R3.4) reads. No Worker APIs here.
export const LANGS = ["en", "vi", "es", "ja", "ko", "zh-Hans"] as const;
export type Lang = (typeof LANGS)[number];
export const PLATFORMS = ["ios", "android"] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface Config {
  minVersion: Record<Platform, string>;
  updateMessage: Partial<Record<Lang, string>>;
  announcement: Partial<Record<Lang, string>>;
  flags: Record<string, boolean>;
}

export const DEFAULT_CONFIG: Config = { minVersion: { ios: "1.0.0", android: "1.0.0" }, updateMessage: {}, announcement: {}, flags: {} };

export class ConfigError extends Error {}
const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const FLAG = /^[a-z][a-zA-Z0-9]{0,39}$/;
const MAX_MESSAGE = 300;

const obj = (v: unknown, what: string): Record<string, unknown> => {
  if (v === undefined || v === null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new ConfigError(`${what} must be an object`);
  return v as Record<string, unknown>;
};

function messages(v: unknown, what: string): Partial<Record<Lang, string>> {
  const o = obj(v, what);
  const out: Partial<Record<Lang, string>> = {};
  for (const k of Object.keys(o)) if (!(LANGS as readonly string[]).includes(k)) throw new ConfigError(`${what}: unknown language ${k}`);
  for (const l of LANGS) {
    const t = o[l];
    if (t === undefined || t === null) continue;
    if (typeof t !== "string") throw new ConfigError(`${what} (${l}) must be text`);
    const s = t.trim();
    if ([...s].length > MAX_MESSAGE) throw new ConfigError(`${what} (${l}) is longer than ${MAX_MESSAGE} characters`);
    if (s) out[l] = s;
  }
  return out;
}

/** Validates a structured config (from the form or the hidden field) and drops empty messages. */
export function validateConfig(raw: unknown): Config {
  const o = obj(raw, "config");
  const mv = obj(o.minVersion, "minVersion");
  const minVersion = {} as Record<Platform, string>;
  for (const p of PLATFORMS) {
    const v = typeof mv[p] === "string" ? (mv[p] as string).trim() : "";
    if (!SEMVER.test(v)) throw new ConfigError(`Minimum version for ${p} must look like 1.2.3`);
    minVersion[p] = v;
  }
  const f = obj(o.flags, "flags");
  const flags: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(f)) {
    if (!FLAG.test(k)) throw new ConfigError(`Flag name "${k}" must start with a lowercase letter and use letters and digits only (max 40)`);
    if (typeof v !== "boolean") throw new ConfigError(`Flag "${k}" must be true or false`);
    flags[k] = v;
  }
  return { minVersion, updateMessage: messages(o.updateMessage, "Update message"), announcement: messages(o.announcement, "Announcement"), flags };
}

/** Flags textarea: one `name=true` or `name=false` per line. */
export function parseFlagLines(text: string): Record<string, unknown> {
  // No prototype, so `__proto__=true` stays a key and the name check rejects it.
  const out: Record<string, unknown> = Object.create(null);
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name, value, ...rest] = line.split("=").map((s) => s.trim());
    if (value === undefined || rest.length || (value !== "true" && value !== "false")) throw new ConfigError(`Flag line "${line.trim()}" must be name=true or name=false`);
    out[name] = value === "true";
  }
  return out;
}

export const flagLines = (flags: Record<string, boolean>) => Object.entries(flags).map(([k, v]) => `${k}=${v}`).join("\n");

/** What the app gets for one platform. */
export function appJson(c: Config, platform: Platform) {
  return {
    minVersion: c.minVersion[platform],
    ...(Object.keys(c.updateMessage).length ? { updateMessage: c.updateMessage } : {}),
    ...(Object.keys(c.announcement).length ? { announcement: c.announcement } : {}),
    flags: c.flags,
  };
}

/** Top-level keys whose app JSON differs, for the "Current -> New" view. */
export function changedKeys(cur: Config, next: Config, platform: Platform) {
  const a: Record<string, unknown> = appJson(cur, platform);
  const b: Record<string, unknown> = appJson(next, platform);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => ({ key: k, from: a[k] === undefined ? "(none)" : JSON.stringify(a[k]), to: b[k] === undefined ? "(none)" : JSON.stringify(b[k]) }));
}
