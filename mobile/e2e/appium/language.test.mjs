// Language picker on a real device: defaults to the phone's language, switches live, survives a relaunch.
// Run: ANDROID_SERIAL=<serial> node --test e2e/appium/language.test.mjs (Appium on :4723, see README.md).
// Assumes the phone is in English with region US (Country then defaults to United States).
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { APP, byText, freshLaunch, newSession, openEditBaby, scrollToId, tapId, typeInto, waitId } from "./lib.mjs";

let d;
before(async () => (d = await newSession()));
after(async () => d?.deleteSession());

const shown = async (re, timeout = 10_000) => (await byText(d, re)).waitForDisplayed({ timeout, timeoutMsg: `"${re}" not shown` });
/** Opens a Select and picks an option; no scroll gesture, which would hit the sheet's backdrop. */
async function pick(select, value) {
  await tapId(d, select);
  await (await waitId(d, `${select}-${value}`)).click();
}

test("language picker: device default, live switch, country follows it until picked, kept after relaunch", { timeout: 240_000 }, async () => {
  await freshLaunch(d);

  // Default comes from the phone: English, so Country defaults to the US schedule, with the note saying why.
  await shown("Welcome");
  await shown("English");
  await typeInto(d, "name-input", "Linh");
  await scrollToId(d, "country-select");
  await shown("United States");
  await shown("Used to pick your baby's vaccine schedule.*");

  // Onboarding: switch live to Vietnamese; the typed name survives, Country follows the language.
  await pick("language-select", "vi");
  await shown("Chào mừng");
  await shown("Tiếng Việt");
  assert.equal(await (await waitId(d, "name-input")).getText(), "Linh");
  await scrollToId(d, "country-select");
  await shown("Việt Nam");
  await shown("Dùng để chọn lịch tiêm chủng.*");

  // A country picked by hand is kept when the language changes again (Japanese alone would default to WHO).
  await pick("country-select", "US");
  await shown("Hoa Kỳ");
  await pick("language-select", "ja");
  await shown("ようこそ");
  await scrollToId(d, "country-select");
  await shown("アメリカ");

  await tapId(d, "continue-button");
  await tapId(d, "reminders-skip", 10_000);
  await tapId(d, "consent-no", 10_000); // the diagnostics question follows onboarding
  await waitId(d, "home-header");

  // Settings: switch live to Vietnamese; the screen stays on Settings and the saved country does not change.
  await tapId(d, "tab-settings");
  await shown("設定");
  await pick("settings-language", "vi");
  await shown("Cài đặt");
  await waitId(d, "settings-country"); // still on Settings after the remount
  await scrollToId(d, "settings-country");
  await shown("Hoa Kỳ");
  await scrollToId(d, "settings-language"); // the remount scrolls back to the top
  await shown("Tiếng Việt");
  await tapId(d, "tab-home");
  await waitId(d, "home-header");

  // Edit baby in the new language: a new name shows on Home.
  await openEditBaby(d);
  await typeInto(d, "edit-baby-name", "Linh Nova");
  await (await waitId(d, "edit-baby-save")).click(); // fixed footer: below scrollToId's safe height
  await waitId(d, "home-header");
  await shown("Linh Nova");

  // Relaunch: the pick is remembered.
  await d.terminateApp(APP);
  await d.activateApp(APP);
  await waitId(d, "home-header", 20_000);
  await tapId(d, "tab-settings");
  await shown("Cài đặt");
});
