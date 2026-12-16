// Appium (UiAutomator2) helpers for real-device tests. See e2e/appium/README.md.
import { execFileSync } from "node:child_process";
import { remote } from "webdriverio";

export const APP = "com.babydiary.app";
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

// Displayed and its center above the system navigation bar (bottom ~7%): a tap there presses Home.
async function tappable(d, el) {
  if (!(await el.isDisplayed().catch(() => false))) return false;
  const [{ y, height }, win] = await Promise.all([el.getLocation().then(async (l) => ({ ...l, ...(await el.getSize()) })), d.getWindowSize()]);
  return y + height / 2 < win.height * 0.93;
}

/** Scrolls the first scrollable view (either way) until the testID is on screen. */
export async function scrollToId(d, id, timeout = 15_000) {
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
  if (reminders) await tapIfShown(d, "Allow");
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
