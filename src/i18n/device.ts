// Device-bound binding. iOS keeps the locale for the app's lifetime; Android may change it while running (picked up on next launch).
import { getLocales } from "expo-localization";

import { formatDate, resolveLang, translate, type Params, type TKey } from "./index.ts";

export const lang = resolveLang(getLocales());
export const t = (key: TKey, params?: Params) => translate(lang, key, params);
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions) => formatDate(lang, iso, opts);
