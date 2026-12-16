// Real-device checks from docs/mvp_plan.md Week 8. Run: npm run e2e:device (see README.md).
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  adb, addDays, addMonths, APP, byDesc, byId, byText, newSession, onboard, pickDate, pushPhoto,
  removePhotos, scrollToId, TEST_PHOTO_DESC, sleep, tapId, tapIfShown, typeInto, waitId,
} from "./lib.mjs";

const PHOTO = fileURLToPath(new URL("fixtures/photo.jpg", import.meta.url));
const only = process.env.ONLY; // run one test by name substring

let d;
before(async () => {
  d = await newSession();
  pushPhoto(PHOTO, "e2e-photo.jpg");
});
after(async () => {
  removePhotos();
  adb("shell", "cmd", "connectivity", "airplane-mode", "disable");
  await d?.deleteSession();
});

const run = (name, opts, fn) => test(name, { skip: only && !name.includes(only), ...opts }, fn);

/** Waits until something other than the app is in front (share sheet), then goes back. */
async function expectShareSheet(timeout) {
  await d.waitUntil(async () => (await d.getCurrentPackage()) !== APP, { timeout, interval: 500, timeoutMsg: "share sheet never opened" });
  await d.back();
}

/** Picks the newest photo in the system photo picker (ours, pushed in before()). */
async function pickPhoto() {
  await tapId(d, "compose-add-photos");
  const item = await byDesc(d, TEST_PHOTO_DESC);
  await item.waitForDisplayed({ timeout: 15_000, timeoutMsg: "photo picker did not open" });
  await item.click();
  await tapIfShown(d, "(?i)(add|done|select)( \\(1\\))?", 5_000);
  await waitId(d, "photo-thumb-0", 20_000);
}

async function newEntry({ note, date, photo = false }) {
  await tapId(d, "tab-add");
  if (date) {
    await tapId(d, "compose-date");
    await pickDate(d, new Date(), date);
  }
  await typeInto(d, "compose-note", note);
  if (photo) await pickPhoto();
  await tapId(d, "compose-save");
  await waitId(d, "home-header", 20_000).catch(() => scrollToId(d, "open-settings"));
}

run("notification is delivered when the clock reaches the reminder", { timeout: 300_000 }, async () => {
  // Puts the 2-month doses' first reminder about a day out, so the clock jump stays short.
  await onboard(d, { name: "Nova", birth: addMonths(new Date(), -2), reminders: true });
  await sleep(3_000); // reminder sync is async after onboarding
  // expo-notifications DATE triggers are inexact alarms: "origWhen <ms> … com.babydiary.app}" then "window=+1h0m0s0ms".
  const alarms = [...adb("shell", "dumpsys", "alarm").matchAll(/origWhen (\d{13}) [^\n]*com\.babydiary\.app\}\n[^\n]*\n[^\n]*window=\+(\d+)h(\d+)m/g)]
    .map(([, when, h, m]) => ({ when: Number(when), window: (h * 60 + Number(m)) * 60_000 }))
    .filter((a) => a.when > Date.now())
    .sort((a, b) => a.when - b.when);
  assert.ok(alarms.length, "no BabyDiary alarm scheduled");
  const { when, window } = alarms[0];
  assert.ok(when - Date.now() < 3 * 86_400_000, `next reminder too far out: ${new Date(when)}`);
  // Home, not terminateApp: a force-stop cancels all of the app's alarms, which a user swiping it away does not.
  await d.execute("mobile: pressKey", { keycode: 3 });
  try {
    adb("shell", "settings", "put", "global", "auto_time", "0");
    adb("shell", "cmd", "alarm", "set-time", String(when + window + 5_000)); // past the window end: must fire now
    await d.openNotifications();
    await (await byText(d, ".*Nova.*")).waitForDisplayed({ timeout: 120_000, timeoutMsg: "reminder not in the shade" });
  } finally {
    adb("shell", "cmd", "statusbar", "collapse");
    adb("shell", "cmd", "alarm", "set-time", String(Date.now())); // the host clock was never moved
    adb("shell", "settings", "put", "global", "auto_time", "1");
  }
});

run("airplane mode: photo entry, export and memory book work offline", { timeout: 300_000 }, async () => {
  await onboard(d, { name: "Kai" });
  adb("shell", "cmd", "connectivity", "airplane-mode", "enable");
  try {
    await newEntry({ note: "Offline photo", photo: true });
    await scrollToId(d, "recent-memory");
    await tapId(d, "open-settings");
    await tapId(d, "settings-export");
    await expectShareSheet(60_000);
    await tapId(d, "settings-book");
    await waitId(d, "book-create");
    await tapId(d, "book-create");
    await expectShareSheet(120_000);
  } finally {
    adb("shell", "cmd", "connectivity", "airplane-mode", "disable");
  }
});

run("voice note records to the 2-minute cap, auto-stops, plays and saves", { timeout: 300_000 }, async () => {
  await onboard(d, { name: "Rio" });
  await tapId(d, "tab-add");
  await tapId(d, "voice-record");
  await tapIfShown(d, "(?i)while using the app|allow");
  await waitId(d, "voice-stop");
  await waitId(d, "voice-play", 150_000); // MAX_VOICE_MS in compose.tsx (spec: max 2 minutes, auto-stop)
  assert.ok(await (await byText(d, "2:00")).isDisplayed(), "saved length is not 2:00");
  await tapId(d, "voice-play");
  await sleep(2_000); // playback starts without an error
  await tapId(d, "compose-save");
  await scrollToId(d, "recent-voice", 20_000);
});

run("12-month memory book with a photo every month", { timeout: 1_800_000 }, async () => {
  const birth = addMonths(new Date(), -12);
  await onboard(d, { name: "Mia", birth });
  for (let m = 0; m < 12; m++) {
    await newEntry({ note: `Month ${m}`, date: addDays(addMonths(birth, m), 3), photo: true });
  }
  await tapId(d, "open-settings");
  await tapId(d, "settings-book");
  await tapId(d, "book-year-1");
  const t0 = Date.now();
  await tapId(d, "book-create");
  await expectShareSheet(600_000);
  console.log(`12-month PDF ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  assert.equal(await (await byId(d, "book-error")).isExisting(), false);
});
