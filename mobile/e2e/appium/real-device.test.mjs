// Real-device checks from docs/mvp_plan.md Week 8. Run: npm run e2e:device (see README.md).
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  adb, addDays, addMonths, APP, BACKUP_NAME, byDesc, byId, byText, clearPin, enterPin, newSession, onboard,
  openEditBaby, pickDate, pushBackup,
  pushPhoto, removeBackup, removePhotos, setPin, scrollToId, TEST_PHOTO_DESC, sleep, tapId, tapIfShown, typeInto, waitId,
} from "./lib.mjs";

const PHOTO = fileURLToPath(new URL("fixtures/photo.jpg", import.meta.url));
const only = process.env.ONLY; // run one test by name substring

let d;
before(async () => {
  d = await newSession();
  pushPhoto(PHOTO, "e2e-photo.jpg");
});
after(async () => {
  // Each step on its own, so one failure does not leave the rest on the phone.
  const tryIt = (fn) => { try { fn(); } catch {} };
  if (pinSet) tryIt(() => clearPin(PIN)); // again here: a timed-out test can skip its own finally. Only if we set it: never touch the owner's own lock
  tryIt(removePhotos);
  tryIt(removeBackup);
  tryIt(() => adb("shell", "cmd", "connectivity", "airplane-mode", "disable"));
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
  await tapId(d, "add-event");
  if (date) {
    await tapId(d, "compose-date");
    await pickDate(d, new Date(), date);
  }
  await typeInto(d, "compose-note", note);
  if (photo) await pickPhoto();
  await (await waitId(d, "compose-save")).click(); // fixed footer: below scrollToId's safe height
  await waitId(d, "home-header", 20_000).catch(() => scrollToId(d, "tab-home"));
}

run("notification is delivered when the clock reaches the reminder", { timeout: 300_000 }, async () => {
  // Puts the 2-month doses' first reminder about a day out, so the clock jump stays short.
  await onboard(d, { name: "Nova", birth: addMonths(new Date(), -2), reminders: true });
  await sleep(3_000); // reminder sync is async after onboarding
  // expo-notifications DATE triggers are inexact alarms: "origWhen <ms> … com.app.colly.babyjournal}" then "window=+1h0m0s0ms".
  const alarms = [...adb("shell", "dumpsys", "alarm").matchAll(/origWhen (\d{13}) [^\n]*com\.app\.colly\.babyjournal\}\n[^\n]*\n[^\n]*window=\+(\d+)h(\d+)m/g)]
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
    // A swipe from the top, not d.openNotifications(): that did not open the shade on a Galaxy S22 (One UI).
    const [w, h] = [...adb("shell", "wm", "size").matchAll(/(\d+)x(\d+)/g)].at(-1).slice(1).map(Number); // last = "Override size" when scaled
    const x = String(Math.round(w / 2));
    adb("shell", "input", "swipe", x, "5", x, String(Math.round(h * 0.8)), "300");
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
    await tapId(d, "tab-settings");
    await tapId(d, "settings-export");
    await expectShareSheet(60_000);
    await tapId(d, "tab-home");
    await openEditBaby(d);
    await tapId(d, "edit-baby-book");
    await (await waitId(d, "book-create")).click(); // fixed footer: below scrollToId's safe height
    await expectShareSheet(120_000);
  } finally {
    adb("shell", "cmd", "connectivity", "airplane-mode", "disable");
  }
});

run("voice note records to the 2-minute cap, auto-stops, plays and saves", { timeout: 300_000 }, async () => {
  await onboard(d, { name: "Rio" });
  await tapId(d, "tab-add");
  await tapId(d, "add-event");
  await tapId(d, "voice-record");
  await tapIfShown(d, "(?i)while using the app|allow");
  await waitId(d, "voice-stop");
  await waitId(d, "voice-play", 150_000); // MAX_VOICE_MS in compose.tsx (spec: max 2 minutes, auto-stop)
  assert.ok(await (await byText(d, "2:00")).isDisplayed(), "saved length is not 2:00");
  await tapId(d, "voice-play");
  await sleep(2_000); // playback starts without an error
  await (await waitId(d, "compose-save")).click(); // fixed footer: below scrollToId's safe height
  await scrollToId(d, "recent-voice", 20_000);
});

run("12-month memory book with a photo every month", { timeout: 1_800_000 }, async () => {
  const birth = addMonths(new Date(), -12);
  await onboard(d, { name: "Mia", birth });
  for (let m = 0; m < 12; m++) {
    await newEntry({ note: `Month ${m}`, date: addDays(addMonths(birth, m), 3), photo: true });
  }
  await openEditBaby(d);
  await tapId(d, "edit-baby-book");
  await tapId(d, "book-year-1");
  const t0 = Date.now();
  await (await waitId(d, "book-create")).click();
  await expectShareSheet(600_000);
  console.log(`12-month PDF ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  assert.equal(await (await byId(d, "book-error")).isExisting(), false);
});

run("restore: a backup file brings back the entry with its photo and the health note", { timeout: 300_000 }, async () => {
  // Not a round trip through the app's own export: the share sheet cannot save a file for the test, so the backup is built in the export format.
  pushBackup(join(tmpdir(), BACKUP_NAME), PHOTO);
  await onboard(d, { name: "Kai" });
  await tapId(d, "tab-settings");
  await tapId(d, "settings-restore");
  await (await byText(d, BACKUP_NAME)).waitForDisplayed({ timeout: 20_000, timeoutMsg: "backup not listed in the file picker" });
  await (await byText(d, BACKUP_NAME)).click();
  await tapIfShown(d, "(?i)select", 3_000); // a slow phone can turn the tap into a selection
  await waitId(d, "restore-replace", 30_000);
  assert.ok(await (await byText(d, ".*Restored Kai.*")).isDisplayed(), "backup summary does not name the baby");
  await tapId(d, "restore-replace");
  await tapId(d, "restore-done", 60_000);
  await waitId(d, "home-header", 20_000); // restored from Settings, lands on the Home tab
  await (await byText(d, "Restored Kai")).waitForDisplayed({ timeout: 20_000 });
  await scrollToId(d, "recent-memory", 20_000);
  assert.ok(await (await byDesc(d, ".*From the backup.*")).isDisplayed(), "restored note not on Home"); // the card is one button: its text is in the label
  await tapId(d, "recent-memory");
  await waitId(d, "photo-thumb-0", 20_000); // the photo came back with the entry
  await d.back();
  await tapId(d, "tab-health");
  await (await byText(d, ".*Vitamin D drops.*")).waitForDisplayed({ timeout: 15_000, timeoutMsg: "health note not restored" });
});

const PIN = "2468";
let pinSet = false;
run("app lock: cold start and a 65 s background lock the diary, the device PIN unlocks it", { timeout: 420_000 }, async () => {
  setPin(PIN); // throws on a phone that already has a lock, and then nothing must try to clear it
  pinSet = true;
  try {
    await onboard(d, { name: "Kai" });
    await tapId(d, "tab-settings");
    await tapId(d, "lock-switch");
    await enterPin(d, PIN);
    await d.waitUntil(async () => (await (await byId(d, "lock-switch")).getAttribute("checked")) === "true", { timeout: 10_000, timeoutMsg: "lock did not turn on" });

    // cold start: covered, and the system prompt opens by itself (enterPin waits for it, so no race with the cover)
    await d.terminateApp(APP);
    await d.activateApp(APP);
    await enterPin(d, PIN);
    await waitId(d, "home-header");
    assert.equal(await (await byId(d, "lock-cover")).isExisting(), false);

    // background for more than a minute: locked again, and the PIN opens it
    adb("shell", "input", "keyevent", "3"); // Home
    await sleep(65_000);
    await d.activateApp(APP);
    await enterPin(d, PIN);
    await waitId(d, "home-header");

    // turn the lock off again
    await tapId(d, "tab-settings");
    await tapId(d, "lock-switch");
    await enterPin(d, PIN);
    await d.waitUntil(async () => (await (await byId(d, "lock-switch")).getAttribute("checked")) === "false", { timeout: 10_000, timeoutMsg: "lock did not turn off" });
  } finally {
    clearPin(PIN); // always: a phone left with a PIN breaks the next run
    pinSet = false;
  }
});
