// Pure: the server's minimum app version. Fails open: anything unreadable never locks someone out of their diary.
import { API_URL } from "./feedback.ts";
import { LANG_NAMES, type Lang } from "../i18n/index.ts";

export const CONFIG_KEY = "remoteConfig";
export type RemoteConfig = { minVersion: string; updateMessage: Partial<Record<Lang, string>> };

type Store = { getItemSync(key: string): string | null; setItemSync(key: string, value: string): void };
type Response = { status: number; json(): Promise<unknown> };

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseConfig(v: unknown): RemoteConfig | null {
  if (!isObj(v) || typeof v.minVersion !== "string" || !VERSION.test(v.minVersion)) return null;
  const updateMessage: RemoteConfig["updateMessage"] = {};
  if (isObj(v.updateMessage))
    for (const l of Object.keys(LANG_NAMES) as Lang[]) {
      const m = v.updateMessage[l];
      if (typeof m === "string" && m.trim()) updateMessage[l] = m.trim();
    }
  return { minVersion: v.minVersion, updateMessage };
}

export function needsUpdate(installed: string | null, min: string | undefined): boolean {
  if (!installed || !min || !VERSION.test(installed) || !VERSION.test(min)) return false;
  const a = installed.split(".").map(Number);
  const b = min.split(".").map(Number);
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i] < b[i];
}

export const updateMessage = (c: RemoteConfig, lang: Lang): string | null => c.updateMessage[lang] ?? c.updateMessage.en ?? null;

/** The last good answer, so a known block also holds offline. */
export function loadConfig(store: Store): RemoteConfig | null {
  try {
    return parseConfig(JSON.parse(store.getItemSync(CONFIG_KEY) ?? "null"));
  } catch {
    return null;
  }
}

/** Sends only the platform. Null on any failure, and then the stored answer stays. */
export async function refreshConfig(d: { store: Store; fetch: (url: string) => Promise<Response>; platform: string }): Promise<RemoteConfig | null> {
  try {
    const res = await d.fetch(`${API_URL}/v1/config?platform=${d.platform}`);
    const c = res.status === 200 ? parseConfig(await res.json()) : null;
    if (!c) return null;
    try {
      d.store.setItemSync(CONFIG_KEY, JSON.stringify(c));
    } catch {} // still valid for this run
    return c;
  } catch {
    return null;
  }
}
