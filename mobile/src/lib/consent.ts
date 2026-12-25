export const CONSENT_KEY = "monitoring.consent";
export type Consent = "undecided" | "on" | "off";

type Store = { getItemSync(key: string): string | null; setItemSync(key: string, value: string): void };

/** Anything but a stored "on"/"off" (missing, damaged) is undecided: nothing is collected until the user chooses. */
export function readConsent(store: Store): Consent {
  const v = store.getItemSync(CONSENT_KEY);
  return v === "on" || v === "off" ? v : "undecided";
}

export function writeConsent(store: Store, on: boolean): Consent {
  const c: Consent = on ? "on" : "off";
  store.setItemSync(CONSENT_KEY, c);
  return c;
}

/** Collection runs only on an explicit yes. */
export const collectionOn = (c: Consent) => c === "on";

/** After a crash: ask to send the unsent report (consent not on), or offer feedback when it was already sent (consent on). Nothing before the user has answered the consent prompt. */
export function crashPrompt(c: Consent, unsent: boolean, crashed: boolean): "ask-send" | "tell-us" | null {
  if (c === "undecided") return null;
  if (c === "on") return crashed ? "tell-us" : null;
  return unsent ? "ask-send" : null;
}
