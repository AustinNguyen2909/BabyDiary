// Language picker on a real device: defaults to the phone's language, switches live, survives a relaunch.
// Run: ANDROID_SERIAL=<serial> node --test e2e/appium/language.test.mjs (Appium on :4723, see README.md).
// Assumes the phone is in English (or a language the app lacks, which falls back to English).
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { APP, byText, freshLaunch, newSession, scrollToId, tapId, typeInto, waitId } from "./lib.mjs";

let d;
before(async () => (d = await newSession()));
after(async () => d?.deleteSession());

const shown = async (re, timeout = 10_000) => (await byText(d, re)).waitForDisplayed({ timeout, timeoutMsg: `"${re}" not shown` });
/** Opens a Select and picks an option; no scroll gesture, which would hit the sheet's backdrop. */
async function pick(select, value) {
  await tapId(d, select);
  await (await waitId(d, `${select}-${value}`)).click();
}

test("language picker: device default, live switch, kept after relaunch", { timeout: 180_000 }, async () => {
  await freshLaunch(d);

  // Default comes from the phone: English.
  await shown("Welcome");
  await shown("English");

  // Onboarding: switch live to Vietnamese; the typed name survives the remount.
  await typeInto(d, "name-input", "Linh");
  await pick("language-select", "vi");
  await shown("Chào mừng");
  await shown("Tiếng Việt");
  assert.equal(await (await waitId(d, "name-input")).getText(), "Linh");

  await pick("country-select", "US");
  await tapId(d, "continue-button");
  await tapId(d, "reminders-skip", 10_000);
  await waitId(d, "home-header");

  // Settings: switch live to Japanese; unsaved edits survive the remount, Save returns Home.
  await tapId(d, "open-settings");
  await shown("Cài đặt");
  await typeInto(d, "settings-name", "Linh Nova");
  await pick("settings-language", "ja");
  await shown("設定");
  await scrollToId(d, "settings-language"); // the remount scrolls back to the top
  await shown("日本語");
  assert.equal(await (await scrollToId(d, "settings-name")).getText(), "Linh Nova");
  await tapId(d, "settings-save");
  await waitId(d, "home-header");
  await shown("Linh Nova");

  // Relaunch: the pick is remembered.
  await d.terminateApp(APP);
  await d.activateApp(APP);
  await waitId(d, "home-header", 20_000);
  await tapId(d, "open-settings");
  await shown("設定");
});
