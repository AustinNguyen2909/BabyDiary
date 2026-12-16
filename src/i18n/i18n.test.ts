import assert from "node:assert/strict";
import { test } from "node:test";
import { ageOn, formatAge } from "../lib/age.ts";
import { countryForLang, DICTS, formatDate, isLang, LANG_NAMES, resolveLang, translate, weekdayNames, type Lang } from "./index.ts";
import { en } from "./locales/en.ts";

const loc = (languageCode: string, languageScriptCode: string | null = null, regionCode: string | null = null) => ({ languageCode, languageScriptCode, regionCode });

test("resolveLang walks the preference list", () => {
  assert.equal(resolveLang([loc("vi", null, "VN")]), "vi");
  assert.equal(resolveLang([loc("zh", "Hans", "CN")]), "zh-Hans");
  assert.equal(resolveLang([loc("zh", "Hant", "TW"), loc("ja", null, "JP")]), "ja");
  assert.equal(resolveLang([loc("zh", null, "TW"), loc("ko")]), "ko"); // no script: region decides
  assert.equal(resolveLang([loc("zh", null, "SG")]), "zh-Hans");
  assert.equal(resolveLang([loc("fr", null, "FR")]), "en");
  assert.equal(resolveLang([]), "en");
  assert.equal(resolveLang([loc("es", null, "MX")]), "es");
});

test("translate: params, plurals, fallbacks", () => {
  assert.equal(translate("en", "home.recommendedFrom", { date: "X" }), "Recommended from X");
  assert.equal(translate("en", "home.dueIn", { count: 1 }), "Due in 1 day");
  assert.equal(translate("en", "home.dueIn", { count: 3 }), "Due in 3 days");
  assert.equal(translate("en", "home.dueIn", { count: 0 }), "Due in 0 days");
  assert.equal(translate("en", "home.recommendedFrom"), "Recommended from {date}"); // unknown param stays visible
  assert.equal(translate("ja", "home.dueIn", { count: 1 }), "あと1日");
  const saved = DICTS.ja["home.settings"];
  try {
    delete (DICTS.ja as Record<string, string>)["home.settings"];
    assert.equal(translate("ja", "home.settings"), "Settings"); // missing at runtime: English
  } finally {
    DICTS.ja["home.settings"] = saved;
  }
});

test("formatAge is localized", () => {
  const a = ageOn("2025-01-01", "2025-01-18"); // 2 weeks, 3 days
  assert.equal(formatAge(a), "2 weeks, 3 days");
  assert.equal(formatAge(a, "vi"), "2 tuần, 3 ngày");
  assert.equal(formatAge(a, "ja"), "2週間3日");
  assert.equal(formatAge(ageOn("2025-01-01", "2025-01-01"), "ja"), "0日");
});

test("dates follow the language", () => {
  assert.equal(formatDate("en", "2025-03-01", { month: "long", year: "numeric" }), "March 2025");
  assert.equal(formatDate("ja", "2025-03-01", { month: "long", year: "numeric" }), "2025年3月");
  assert.equal(weekdayNames("en").join(), "Mon,Tue,Wed,Thu,Fri,Sat,Sun");
});

test("every locale has exactly the keys and placeholders of en", () => {
  const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const lang of Object.keys(DICTS) as Lang[]) {
    assert.deepEqual(Object.keys(DICTS[lang]).sort(), Object.keys(en).sort(), lang);
    for (const [k, v] of Object.entries(en)) assert.equal(ph(DICTS[lang][k as keyof typeof en]), ph(v), `${lang} ${k}`);
  }
});

test("countryForLang: vi is Vietnam, en uses the region among US/GB/AU, else WHO", () => {
  assert.equal(countryForLang("vi", "US"), "VN");
  assert.equal(countryForLang("en", "GB"), "GB");
  assert.equal(countryForLang("en", "VN"), "WHO");
  assert.equal(countryForLang("en", null), "WHO");
  assert.equal(countryForLang("ja", "AU"), "WHO");
});

test("LANG_NAMES covers every dictionary; isLang rejects unknown codes", () => {
  assert.deepEqual(Object.keys(LANG_NAMES).sort(), Object.keys(DICTS).sort());
  assert.equal(isLang("ja"), true);
  assert.equal(isLang("fr"), false);
  assert.equal(isLang("constructor"), false);
  assert.equal(isLang(null), false);
});
