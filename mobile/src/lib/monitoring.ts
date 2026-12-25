// Device glue: switches Firebase collection (all off by default in firebase.json). Never throws: a Firebase failure must not break the app.
import { getAnalytics, setAnalyticsCollectionEnabled } from "@react-native-firebase/analytics";
import { getCrashlytics, setCrashlyticsCollectionEnabled } from "@react-native-firebase/crashlytics";
import { getPerformance } from "@react-native-firebase/perf";
import Storage from "expo-sqlite/kv-store";

import { collectionOn, readConsent, writeConsent, type Consent } from "./consent";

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
  return c;
}

/** At app start: the stored choice; undecided and off collect nothing. */
export const applyStoredConsent = () => applyConsent(collectionOn(getConsent()));
