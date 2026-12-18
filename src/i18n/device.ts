// Device-bound binding. Language: the user's pick (persisted), else the phone's preferred languages, else English.
import { getLocales } from "expo-localization";
import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

import { countryForLang, formatDate, isLang, resolveLang, translate, type Lang, type Params, type TKey } from "./index.ts";

const KEY = "app:lang";
const stored = Storage.getItemSync(KEY);
export let lang: Lang = isLang(stored) ? stored : resolveLang(getLocales()); // live binding: t / fmtDate read it at call time
const listeners = new Set<() => void>();

/** Switches the app language now and remembers it. Root Stack is keyed by lang, so screens remount in the new language. */
export function setLang(next: Lang) {
  Storage.setItemSync(KEY, next);
  if (next === lang) return;
  lang = next;
  listeners.forEach((l) => l());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => lang,
    () => lang, // server snapshot: web.output is "server", and the release export renders it
  );
}

/** Vaccine-schedule country implied by the current app language (see countryForLang). */
export const defaultCountry = () => countryForLang(lang, getLocales()[0]?.regionCode);

export const t = (key: TKey, params?: Params) => translate(lang, key, params);
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions) => formatDate(lang, iso, opts);
export const fmtTime = (d: Date) => new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }).format(d);
