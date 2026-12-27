import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import Storage from "expo-sqlite/kv-store";

import { parseTheme, splitTheme, type ThemeChoice } from "./theme-choice.ts";

const KEY = "theme:override";
let choice = parseTheme(Storage.getItemSync(KEY));
const listeners = new Set<() => void>();

export const getThemeOverride = () => choice;

// A colour change keeps the same colour scheme, so it needs its own subscription.
export function useThemeOverride() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    getThemeOverride,
    getThemeOverride, // server snapshot: web.output is "server"
  );
}

/** Applies to the whole app (useTheme, StatusBar, native pickers); "unspecified" follows the OS. */
// setColorScheme is missing on web, which the release export renders for its server manifest.
export function applyThemeOverride(next: ThemeChoice, persist = false) {
  if (persist) Storage.setItemSync(KEY, next);
  choice = next;
  const [mode] = splitTheme(next);
  Appearance.setColorScheme?.(mode === "auto" ? "unspecified" : mode);
  listeners.forEach((l) => l());
}
