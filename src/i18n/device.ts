// Device-bound binding. iOS keeps the locale for the app's lifetime; Android may change it while running (picked up on next launch).
import { getLocales } from "expo-localization";
import { useSyncExternalStore } from "react";

import { COUNTRIES } from "../lib/vaccines.ts";
import { formatDate, langForCountry, resolveLang, translate, type Lang, type Params, type TKey } from "./index.ts";

const deviceLang = resolveLang(getLocales());
export let lang: Lang = deviceLang; // live binding: t / fmtDate read it at call time
const listeners = new Set<() => void>();

/** Applies the language implied by the country (VN = Vietnamese, else the phone's). Returns true if it changed. */
export function setLangForCountry(country: string): boolean {
  const next = langForCountry(country, deviceLang);
  if (next === lang) return false;
  lang = next;
  listeners.forEach((l) => l());
  return true;
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => lang,
    () => lang, // server snapshot: web.output is "server", and the release export renders it
  );
}

/** Device region if we have a schedule for it, else WHO. */
export function defaultCountry(): string {
  const region = getLocales()[0]?.regionCode ?? "";
  return COUNTRIES.includes(region) ? region : "WHO";
}

export const t = (key: TKey, params?: Params) => translate(lang, key, params);
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions) => formatDate(lang, iso, opts);
