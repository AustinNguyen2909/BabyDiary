import * as LocalAuthentication from "expo-local-authentication";
import Storage from "expo-sqlite/kv-store";

const KEY = "lock:enabled";

export function isLockEnabled(): boolean {
  try {
    return Storage.getItemSync(KEY) === "1";
  } catch {
    return false;
  }
}

export function setLockEnabled(on: boolean) {
  Storage.setItemSync(KEY, on ? "1" : "0");
}

export async function hasDeviceLock(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

const UNAVAILABLE = ["passcode_not_set", "not_enrolled", "not_available"];

export type AuthResult = "ok" | "fail" | "unavailable";

/**
 * failOpen (unlock, turning off): a phone with no passcode counts as "ok", so a parent never loses the diary to this setting.
 * Not failOpen (turning on): only a real success is "ok"; a missing passcode is "unavailable".
 * Device passcode stays allowed (no disableDeviceFallback).
 */
export async function authenticate(promptMessage: string, cancelLabel: string, failOpen: boolean): Promise<AuthResult> {
  try {
    const gone: AuthResult = failOpen ? "ok" : "unavailable";
    if (!(await hasDeviceLock())) return gone;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel });
    if (r.success) return "ok";
    return UNAVAILABLE.includes(r.error) ? gone : "fail";
  } catch {
    return "fail";
  }
}
