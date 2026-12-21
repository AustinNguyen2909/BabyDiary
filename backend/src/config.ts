// Reads the `config` rows written by the admin portal (admin/src/configLogic.ts is the contract).
const LANGS = ["en", "vi", "es", "ja", "ko", "zh-Hans"];
const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const FLAG = /^[a-z][a-zA-Z0-9]{0,39}$/;
const DEFAULT_MIN = "1.0.0";

export type Platform = "ios" | "android";
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function messages(v: unknown): Record<string, string> | null {
  if (!isObj(v)) return null;
  const out: Record<string, string> = {};
  for (const l of LANGS) {
    const t = v[l];
    if (typeof t === "string" && t.trim() && [...t.trim()].length <= 300) out[l] = t.trim();
  }
  return out;
}

/** Builds the answer from raw rows; a missing or wrong-shaped row falls back to its default. */
export function buildConfig(rows: { key: string; value_json: string }[], platform: Platform) {
  const parsed: Record<string, unknown> = Object.create(null); // a `__proto__` row stays a plain key
  for (const r of rows) {
    try {
      parsed[r.key] = JSON.parse(r.value_json);
    } catch {
      console.warn("config row unreadable:", r.key); // key name only, never values
    }
  }
  const min = isObj(parsed.minVersion) ? parsed.minVersion[platform] : undefined;
  if (parsed.minVersion !== undefined && !(typeof min === "string" && SEMVER.test(min))) console.warn("config row invalid:", "minVersion");
  const flags: Record<string, boolean> = {};
  if (isObj(parsed.flags)) {
    for (const [k, v] of Object.entries(parsed.flags)) if (FLAG.test(k) && typeof v === "boolean") flags[k] = v;
  } else if (parsed.flags !== undefined) console.warn("config row invalid:", "flags");

  const update = messages(parsed.updateMessage);
  const announcement = messages(parsed.announcement);
  return {
    minVersion: typeof min === "string" && SEMVER.test(min) ? min : DEFAULT_MIN,
    ...(update && Object.keys(update).length ? { updateMessage: update } : {}),
    ...(announcement && Object.keys(announcement).length ? { announcement } : {}),
    flags,
  };
}
