// Device glue: switches Firebase collection (all off by default in firebase.json). Never throws: a Firebase failure must not break the app.
import { getAnalytics, logEvent, setAnalyticsCollectionEnabled } from "@react-native-firebase/analytics";
import { checkForUnsentReports, deleteUnsentReports, didCrashOnPreviousExecution, getCrashlytics, log, recordError, setCrashlyticsCollectionEnabled } from "@react-native-firebase/crashlytics";
import { getPerformance, trace } from "@react-native-firebase/perf";
import Storage from "expo-sqlite/kv-store";

import { collectionOn, crashPrompt, readConsent, writeConsent, type Consent } from "./consent";
import { safeError, type Events } from "./events";
import { appRun } from "./rating";

// Uncaught JS errors: Crashlytics and React Native's own crash both record error.message, so hand them a copy without it.
// getCrashlytics() first: it installs its handler on first use, and ours must run before it. Dev keeps the real message for the red box.
if (!__DEV__) {
  try {
    getCrashlytics();
  } catch {}
  const next = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((e, fatal) => next(safeError("uncaught", e), fatal));
}

export function applyConsent(on: boolean) {
  const run = (f: () => Promise<unknown>) => {
    try {
      f().catch(() => {});
    } catch {}
  };
  run(async () => setCrashlyticsCollectionEnabled(getCrashlytics(), on));
  run(async () => setAnalyticsCollectionEnabled(getAnalytics(), on));
  run(async () => void (getPerformance().dataCollectionEnabled = on)); // isPerformanceCollectionEnabled is getter-only; this setter calls native
}

export function getConsent(): Consent {
  try {
    return readConsent(Storage);
  } catch {
    return "undecided";
  }
}

/** Stores the choice and applies it at once. */
export function setConsent(on: boolean): Consent {
  let c: Consent = on ? "on" : "off";
  try {
    c = writeConsent(Storage, on);
  } catch {}
  applyConsent(collectionOn(c));
  if (collectionOn(c)) answerUnsentReports(true); // a yes covers a crash saved while undecided: send it now, not next launch
  return c;
}

/** At app start: the stored choice; undecided and off collect nothing. */
export const applyStoredConsent = () => applyConsent(collectionOn(getConsent()));

/** What to ask after a crash on the previous run; null on no crash or any Firebase failure. */
export async function crashPromptNow(): Promise<"ask-send" | "tell-us" | null> {
  try {
    const consent = getConsent();
    if (consent === "undecided") return null;
    const c = getCrashlytics();
    // checkForUnsentReports throws while collection is on (reports go out by themselves), so ask each case only its own question.
    return consent === "on" ? crashPrompt(consent, false, await didCrashOnPreviousExecution(c)) : crashPrompt(consent, await checkForUnsentReports(c), false);
  } catch {
    return null;
  }
}

export function answerUnsentReports(send: boolean) {
  try {
    const c = getCrashlytics();
    // shortcut: RNFB 27.2's JS sendUnsentReports does nothing while collection is off (exactly when we ask), so call the native method, which sends unconditionally; drop when RNFB fixes the guard.
    if (send) (c as unknown as { native: { sendUnsentReports(): void } }).native.sendUnsentReports();
    else deleteUnsentReports(c).catch(() => {});
  } catch {}
}

const sharing = () => collectionOn(getConsent());

export function track<K extends keyof Events>(name: K, ...[params]: Events[K] extends undefined ? [] : [params: Events[K]]) {
  try {
    if (!sharing()) return;
    const sent = params && Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "boolean" ? Number(v) : v]));
    logEvent(getAnalytics(), name as string, sent);
  } catch {}
}

/** A caught error worth knowing about; safeError keeps its message out. */
export function reportError(step: string, e: unknown) {
  appRun.errored = true; // before the consent check: no rating prompt after an error, whatever the consent
  try {
    if (sharing()) recordError(getCrashlytics(), safeError(step, e));
  } catch {}
}

export function breadcrumb(screen: string) {
  try {
    if (sharing()) log(getCrashlytics(), screen);
  } catch {}
}

/** Runs fn once, inside a Perf trace when collection is on. */
export async function traced<T>(name: string, fn: () => Promise<T>): Promise<T> {
  let running: ReturnType<typeof trace> | undefined;
  try {
    if (sharing()) {
      running = trace(getPerformance(), name);
      running.start();
    }
  } catch {
    running = undefined;
  }
  try {
    return await fn();
  } finally {
    try {
      running?.stop();
    } catch {}
  }
}
