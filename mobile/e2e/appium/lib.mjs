// Appium (UiAutomator2) helpers for real-device tests. See e2e/appium/README.md.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { zipSync } from "fflate";
import { remote } from "webdriverio";

export const APP = "com.app.colly.babyjournal";
export const UDID =
  process.env.ANDROID_SERIAL ??
  execFileSync("adb", ["devices"], { encoding: "utf8" }).split("\n").slice(1).find((l) => /\tdevice$/.test(l))?.split("\t")[0];
if (!UDID) throw new Error("No Android device in `adb devices`");

export const adb = (...args) => execFileSync("adb", ["-s", UDID, ...args], { encoding: "utf8" });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function newSession() {
  return remote({
    hostname: "127.0.0.1",
    port: Number(process.env.APPIUM_PORT ?? 4723),
    logLevel: "warn",
    connectionRetryTimeout: 240_000, // first session installs the UiAutomator2 server on the phone
    capabilities: {
      platformName: "Android",
      "appium:automationName": "UiAutomator2",
      "appium:udid": UDID,
      "appium:appPackage": APP,
      "appium:appActivity": ".MainActivity",
      "appium:noReset": true,
      "appium:autoLaunch": false,
      "appium:newCommandTimeout": 900,
    },
  });
}

/** Fresh install state (also revokes permissions), then opens the app. */
export async function freshLaunch(d) {
  adb("shell", "cmd", "statusbar", "collapse"); // a failed run can leave the shade open over the app
  adb("shell", "pm", "clear", APP);
  await d.activateApp(APP);
}

const sel = (s) => `android=${s}`;
// React Native maps testID to the resource-id.
export const byId = (d, id) => d.$(sel(`new UiSelector().resourceId("${id}")`));
export const byText = (d, re) => d.$(sel(`new UiSelector().textMatches("${re}")`));
export const byDesc = (d, re) => d.$(sel(`new UiSelector().descriptionMatches("${re}")`));

export async function waitId(d, id, timeout = 15_000) {
  const el = await byId(d, id);
  await el.waitForDisplayed({ timeout, timeoutMsg: `#${id} not shown after ${timeout} ms` });
  return el;
}

export async function tapId(d, id, timeout) {
  await (await scrollToId(d, id, timeout)).click();
}

// Displayed, and its center above what would take the tap instead: the floating tab bar (its raised + is the highest point)
// on the four tabs, else the system navigation bar (bottom ~7%, a tap there presses Home).
async function tappable(d, el) {
  if (!(await el.isDisplayed().catch(() => false))) return false;
  const [{ y, height }, win] = await Promise.all([el.getLocation().then(async (l) => ({ ...l, ...(await el.getSize()) })), d.getWindowSize()]);
  const add = await byId(d, "tab-add");
  const overBar = await add.isDisplayed().catch(() => false);
  return y + height / 2 < (overBar ? (await add.getLocation()).y : win.height * 0.93);
}

/** Scrolls the first scrollable view (either way) until the testID is on screen. */
export async function scrollToId(d, id, timeout = 15_000) {
  if (id.startsWith("tab-")) return waitId(d, id, timeout); // the bar floats: scrolling never moves it, and its centre can sit below the 93% line
  const el = await byId(d, id);
  if (await tappable(d, el)) return el;
  for (const dir of ["down", "up"]) {
    for (let i = 0; i < 8; i++) {
      await d.execute("mobile: scrollGesture", { left: 100, top: 400, width: 800, height: 1200, direction: dir, percent: 0.7 }).catch(() => {});
      if (await tappable(d, el)) return el;
    }
  }
  return waitId(d, id, timeout);
}

/** Home → the baby menu → Edit baby for the first baby. No scroll gesture inside the menu: it would hit its backdrop. */
export async function openEditBaby(d) {
  await tapId(d, "baby-switch");
  await (await waitId(d, "baby-edit-0")).click();
}

export async function typeInto(d, id, text) {
  const el = await waitId(d, id);
  await el.click();
  await el.setValue(text);
  if (await d.isKeyboardShown()) await d.hideKeyboard();
}

/** Taps a system dialog button if it shows up (permission prompts). */
export async function tapIfShown(d, re, timeout = 4_000) {
  const el = await byText(d, re);
  if (await el.waitForDisplayed({ timeout }).then(() => true, () => false)) await el.click();
}

/**
 * Drives the Android DatePickerDialog (calendar mode) from its current value to `target`,
 * paging months with the prev/next arrows, then taps the day and OK.
 */
export async function pickDate(d, from, target) {
  const months = (target.getFullYear() - from.getFullYear()) * 12 + target.getMonth() - from.getMonth();
  const arrow = await d.$(`id=android:id/${months < 0 ? "prev" : "next"}`);
  await (await d.$("id=android:id/month_view")).waitForDisplayed({ timeout: 10_000 });
  for (let i = 0; i < Math.abs(months); i++) {
    await arrow.click();
    await sleep(300); // page animation
  }
  const label = target.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }); // "05 December 2025"
  await (await d.$(`~${label}`)).click();
  await (await d.$("id=android:id/button1")).click();
}

export const addMonths = (date, n) => new Date(date.getFullYear(), date.getMonth() + n, date.getDate());
export const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** Onboards a US baby; reminders on/off. Leaves the app on Home. */
export async function onboard(d, { name, birth, reminders = false }) {
  await freshLaunch(d);
  await typeInto(d, "name-input", name);
  if (birth) {
    await tapId(d, "birth-date-button");
    await pickDate(d, new Date(), birth);
  }
  await tapId(d, "country-select");
  await (await waitId(d, "country-select-US")).click(); // no scroll gesture: it would hit the sheet's backdrop
  await tapId(d, "continue-button");
  await tapId(d, reminders ? "reminders-yes" : "reminders-skip", 10_000);
  if (reminders) await tapIfShown(d, "Allow", 15_000); // the system dialog can take several seconds on a real phone
  await tapId(d, "consent-no", 10_000); // the diagnostics question follows onboarding
  await waitId(d, "home-header");
}

/** Push a JPEG into the gallery so the system photo picker shows it first. */
export const PHOTO_DIR = "/sdcard/Pictures/BabyDiaryE2E";
export function pushPhoto(localPath, name) {
  adb("shell", "mkdir", "-p", PHOTO_DIR);
  adb("push", localPath, `${PHOTO_DIR}/${name}`);
  // A date no real photo has, so the picker lists it first and the test never picks the owner's photos.
  adb("shell", "touch", "-t", "203001011200", `${PHOTO_DIR}/${name}`);
  scanMedia();
}
export const TEST_PHOTO_DESC = "Photo taken on Jan 1, 2030.*";
export function removePhotos() {
  adb("shell", "rm", "-rf", PHOTO_DIR);
  scanMedia();
}
// The scan broadcast is a no-op since Android 10; this asks MediaProvider directly.
const scanMedia = () => adb("shell", "content", "call", "--uri", "content://media", "--method", "scan_volume", "--arg", "external_primary");

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const BACKUP_DIR = "/sdcard/Download";
export const BACKUP_NAME = "babydiary-appium.zip";

/**
 * Writes a backup ZIP in the app's own export format (src/lib/export.ts, version 2) and pushes it to Downloads:
 * one baby, one entry with a photo, one health note. Built here because the share sheet cannot save a file for the test.
 */
export function pushBackup(tmpPath, photoPath, { baby = "Restored Kai", note = "From the backup", health = "Vitamin D drops" } = {}) {
  const today = new Date();
  const photo = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg";
  const data = {
    format: "babydiary-export",
    version: 2,
    exportedAt: today.toISOString(),
    babies: [{ id: "baby-1", name: baby, birth_date: iso(addDays(today, -30)), due_date: null, country: "US", show_leaps: 1 }],
    entries: [{ id: "entry-1", baby_id: "baby-1", date: iso(today), category: "diary", note, milestone_tag: null, created_at: today.toISOString() }],
    photos: [{ id: "photo-1", entry_id: "entry-1", file_name: photo, position: 0 }],
    audio: [],
    vaccineRecords: [],
    healthLog: [{ id: "health-1", baby_id: "baby-1", at: `${iso(today)}T09:30`, kind: "medicine", temp_c: null, text: health, note: null }],
    food: [],
    growth: [],
  };
  const enc = new TextEncoder();
  writeFileSync(tmpPath, zipSync({ "data.json": enc.encode(JSON.stringify(data)), [`photos/${photo}`]: [readFileSync(photoPath), { level: 0 }] }));
  adb("push", tmpPath, `${BACKUP_DIR}/${BACKUP_NAME}`);
  scanMedia(); // so the document picker lists it
}
export const removeBackup = () => {
  adb("shell", "rm", "-f", `${BACKUP_DIR}/${BACKUP_NAME}`);
  scanMedia();
};

// ---- device PIN, for the app lock test ----
export const setPin = (pin) => adb("shell", "locksettings", "set-pin", pin);
export const clearPin = (pin) => adb("shell", "locksettings", "clear", "--old", pin);

/** Types the PIN into the system credential prompt (the app is behind it), then waits for the app to be back in front. */
export async function enterPin(d, pin) {
  // The prompt is a SystemUI window over the app (the app stays the focused activity), so watch window focus, not the package.
  const prompt = () => /mCurrentFocus=.*BiometricPrompt/.test(adb("shell", "dumpsys", "window", "displays")); // the full dump can pass execFileSync's 1 MB buffer on a busy phone
  await d.waitUntil(async () => prompt(), { timeout: 30_000, interval: 500, timeoutMsg: "system credential prompt did not open" }); // a cold start on a busy phone takes ~10 s
  // The field takes focus a moment after the prompt appears (longer on a just-booted phone), so type again if it stays open.
  for (let i = 0; i < 3; i++) {
    await sleep(1_000);
    if (i > 0) adb("shell", "input", "keyevent", ...Array(8).fill("67")); // Delete: drop a half-typed PIN from the try that missed
    adb("shell", "input", "text", pin);
    if (!prompt()) return; // an earlier, slow try got through meanwhile: Enter would press a button in the app
    adb("shell", "input", "keyevent", "66"); // Enter
    // A starved emulator takes ~3 s per key, so give each try long enough to finish before typing again.
    if (await d.waitUntil(async () => !prompt(), { timeout: 20_000, interval: 500 }).catch(() => false)) return;
  }
  throw new Error("the prompt did not close after the PIN");
}
