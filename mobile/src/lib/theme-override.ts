import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import Storage from "expo-sqlite/kv-store";

import { parseTheme, type ThemeName } from "./theme-choice.ts";

const KEY = "theme:override";
let choice = parseTheme(Storage.getItemSync(KEY));
const listeners = new Set<() => void>();

export const getThemeOverride = () => choice;

// Light and Pink are both the "light" colour scheme, so a switch between them needs its own subscription.
export function useThemeOverride() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    getThemeOverride,
    getThemeOverride, // server snapshot: web.output is "server"
  );
}

/** Applies to the whole app (useTheme, StatusBar, native pickers); "unspecified" follows the OS. */
// setColorScheme is missing on web, which the release export renders for its server manifest.
export function applyThemeOverride(next: ThemeName | null, persist = false) {
  if (persist && next) Storage.setItemSync(KEY, next);
  choice = next;
  Appearance.setColorScheme?.(next === null ? "unspecified" : next === "dark" ? "dark" : "light");
  listeners.forEach((l) => l());
}
