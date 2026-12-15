import { Appearance } from "react-native";
import Storage from "expo-sqlite/kv-store";

export type ThemeOverride = "system" | "dark" | "light";
const KEY = "theme:override";

export function getThemeOverride(): ThemeOverride {
  const v = Storage.getItemSync(KEY);
  return v === "dark" || v === "light" ? v : "system";
}

/** Applies to the whole app (useColorScheme, StatusBar, native pickers); null-ish "unspecified" follows the OS. */
export function applyThemeOverride(mode: ThemeOverride, persist = false) {
  if (persist) Storage.setItemSync(KEY, mode);
  Appearance.setColorScheme(mode === "system" ? "unspecified" : mode);
}
