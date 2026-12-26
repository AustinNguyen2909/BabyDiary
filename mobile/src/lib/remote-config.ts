// Pure: the server's minimum app version. Fails open: anything unreadable never locks someone out of their diary.
import { API_URL } from "./feedback.ts";
import { LANG_NAMES, type Lang } from "../i18n/index.ts";

export const CONFIG_KEY = "remoteConfig";
const DISMISSED_KEY = "announcementDismissed";
type Texts = Partial<Record<Lang, string>>;
export type RemoteConfig = { minVersion: string; updateMessage: Texts; announcement: Texts };

type Store = { getItemSync(key: string): string | null; setItemSync(key: string, value: string): void };
type Response = { status: number; json(): Promise<unknown> };

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Keys come out in LANG_NAMES order, so equal texts always serialize the same.
function parseTexts(v: unknown): Texts {
  const texts: Texts = {};
  if (isObj(v))
    for (const l of Object.keys(LANG_NAMES) as Lang[]) {
      const m = v[l];
      if (typeof m === "string" && m.trim()) texts[l] = m.trim();
    }
  return texts;
}

export function parseConfig(v: unknown): RemoteConfig | null {
  if (!isObj(v) || typeof v.minVersion !== "string" || !VERSION.test(v.minVersion)) return null;
  return { minVersion: v.minVersion, updateMessage: parseTexts(v.updateMessage), announcement: parseTexts(v.announcement) };
}

export function needsUpdate(installed: string | null, min: string | undefined): boolean {
  if (!installed || !min || !VERSION.test(installed) || !VERSION.test(min)) return false;
  const a = installed.split(".").map(Number);
  const b = min.split(".").map(Number);
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i] < b[i];
}

const pick = (texts: Texts, lang: Lang): string | null => texts[lang] ?? texts.en ?? null;

export const updateMessage = (c: RemoteConfig, lang: Lang): string | null => pick(c.updateMessage, lang);

/** The announcement to show, or null. `id` is its content, so a changed text shows again. */
export function announcement(c: RemoteConfig | null, store: Store, lang: Lang): { id: string; text: string } | null {
  const text = c && pick(c.announcement, lang);
  if (!c || !text) return null;
  const id = JSON.stringify(c.announcement);
  try {
    return store.getItemSync(DISMISSED_KEY) === id ? null : { id, text };
  } catch {
    return null;
  }
}

export function dismissAnnouncement(store: Store, id: string): void {
  try {
    store.setItemSync(DISMISSED_KEY, id);
  } catch {} // it may come back later; better than a crash
}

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
