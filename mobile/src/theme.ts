import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";

import type { ThemeName } from "./lib/theme-choice.ts";
import { useThemeOverride } from "./lib/theme-override.ts";

// "Dusk & Lullaby" tokens — see DESIGN.md §2. Screens never use hex: only these roles.
export const darkTheme = {
  bg: "#171524",
  surface: "#221F34",
  surfaceAlt: "#1C192C",
  surfaceHigh: "#2B2740",
  border: "#312D48",
  borderStrong: "#443E63",
  text: "#ECE7F5",
  textMuted: "#A8A1BE",
  textSubtle: "#8D86A5",
  primary: "#EBB096",
  onPrimary: "#1E1826",
  primarySoft: "rgba(235, 176, 150, 0.14)",
  onPrimarySoft: "#EBB096", // text and icons on primarySoft
  secondary: "#8FB8A6",
  secondarySoft: "rgba(143, 184, 166, 0.15)",
  onSecondarySoft: "#CBE3D8",
  alert: "#E29564",
  onAlert: "#1E1826",
  alertSurface: "#2B2026",
  alertBorder: "rgba(226, 149, 100, 0.35)",
  alertWell: "rgba(226, 149, 100, 0.16)",
  danger: "#D97C75",
  dangerSoft: "rgba(217, 124, 117, 0.14)",
  photoDim: "rgba(23, 21, 36, 0.14)",
  scrim: "rgba(23, 21, 36, 0.55)",
  scrimStrong: "rgba(23, 21, 36, 0.78)",
  onScrim: "#ECE7F5",
  catDiary: "#B5A8E0",
  catMilestone: "#E8C27A",
  catVaccine: "#E29564",
  catHealth: "#8FB8A6",
  switchThumb: "#FFFFFF",
  shadow: "#252134",
  shadowOpacity: 0, // Dusk: hierarchy from surface steps + hairlines, no drop shadows
};

export type Tokens = typeof darkTheme;

export const lightTheme: Tokens = {
  bg: "#F7F4F1",
  surface: "#FFFDFA",
  surfaceAlt: "#EFEAE5",
  surfaceHigh: "#FFFFFF",
  border: "#E4DDD6",
  borderStrong: "#CFC5BC",
  text: "#252134",
  textMuted: "#635D74",
  textSubtle: "#857E96",
  primary: "#E49D83",
  onPrimary: "#252134",
  primarySoft: "rgba(217, 136, 107, 0.15)",
  onPrimarySoft: "#8A4630",
  secondary: "#6D9C89",
  secondarySoft: "rgba(109, 156, 137, 0.14)",
  onSecondarySoft: "#2B4A3E",
  alert: "#C9703B",
  onAlert: "#1E1826",
  alertSurface: "#FDF2E9",
  alertBorder: "rgba(201, 112, 59, 0.30)",
  alertWell: "rgba(201, 112, 59, 0.14)",
  danger: "#B64E46",
  dangerSoft: "rgba(182, 78, 70, 0.10)",
  photoDim: "rgba(23, 21, 36, 0)",
  scrim: "rgba(23, 21, 36, 0.55)",
  scrimStrong: "rgba(23, 21, 36, 0.78)",
  onScrim: "#ECE7F5",
  catDiary: "#7A6CB5",
  catMilestone: "#C48F2D",
  catVaccine: "#C9703B",
  catHealth: "#4E8B76",
  switchThumb: "#FFFFFF",
  shadow: "#252134",
  shadowOpacity: 0.05,
};

export const pinkTheme: Tokens = {
  ...lightTheme, // alert, danger, category and sage roles are the light ones
  bg: "#FBF4F6",
  surface: "#FFFCFD",
  surfaceAlt: "#F5E9ED",
  surfaceHigh: "#FFFFFF",
  border: "#EBDCE2",
  borderStrong: "#D9C2CC",
  text: "#2E2030",
  textMuted: "#6B5870",
  textSubtle: "#8C7890",
  primary: "#E58FAB",
  onPrimary: "#2E2030",
  primarySoft: "rgba(214, 92, 132, 0.14)",
  onPrimarySoft: "#8E2F52",
  photoDim: "rgba(46, 32, 48, 0)",
  scrim: "rgba(46, 32, 48, 0.55)",
  scrimStrong: "rgba(46, 32, 48, 0.78)",
  onScrim: "#FBF4F6",
  shadow: "#2E2030",
};

export const themes: Record<ThemeName, Tokens> = { dark: darkTheme, light: lightTheme, pink: pinkTheme };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };
export const radius = { sm: 12, md: 16, lg: 22, xl: 28, pill: 9999 };

export const FONT = "Plus Jakarta Sans"; // embedded by the expo-font plugin (app.json); Android maps fontWeight via fontDefinitions

const num: TextStyle = { fontFamily: FONT, fontVariant: ["tabular-nums"] };
export const type = {
  display: { fontFamily: FONT, fontSize: 28, fontWeight: "700", lineHeight: 34, letterSpacing: -0.5 },
  title: { fontFamily: FONT, fontSize: 22, fontWeight: "700", lineHeight: 28, letterSpacing: -0.3 },
  section: { fontFamily: FONT, fontSize: 18, fontWeight: "700", lineHeight: 24, letterSpacing: -0.2 },
  cardTitle: { fontFamily: FONT, fontSize: 17, fontWeight: "600", lineHeight: 23, letterSpacing: -0.1 },
  body: { fontFamily: FONT, fontSize: 16, fontWeight: "400", lineHeight: 23 },
  bodyMedium: { fontFamily: FONT, fontSize: 16, fontWeight: "600", lineHeight: 22 },
  caption: { fontFamily: FONT, fontSize: 14, fontWeight: "500", lineHeight: 19 },
  eyebrow: { fontFamily: FONT, fontSize: 12, fontWeight: "700", lineHeight: 16, letterSpacing: 0.8, textTransform: "uppercase" },
  num,
} satisfies Record<string, TextStyle>;

// The user's pick, else the phone's scheme; null/unspecified falls back to Dusk, the signature default.
export function useTheme() {
  const system = useColorScheme();
  const name: ThemeName = useThemeOverride() ?? (system === "light" ? "light" : "dark");
  return { name, tokens: themes[name], isDark: name === "dark" };
}

/** Light-mode card elevation; Dusk gets none (shadowOpacity 0). */
export const cardShadow = (t: Tokens) =>
  ({ shadowColor: t.shadow, shadowOpacity: t.shadowOpacity, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: t.shadowOpacity ? 2 : 0 }) as const;

/** Builds the three sheets once at import; the returned hook picks the active one. */
type Styles = Record<string, ViewStyle | TextStyle | ImageStyle>;
// `S & Styles` mirrors StyleSheet.create's signature so literal style values ("row", "700") don't widen.
export function makeStyles<S extends Styles>(f: (t: Tokens) => S & Styles) {
  const sheets = { dark: StyleSheet.create(f(darkTheme)), light: StyleSheet.create(f(lightTheme)), pink: StyleSheet.create(f(pinkTheme)) };
  return () => sheets[useTheme().name];
}

export const catColor = (t: Tokens, c: "diary" | "milestone" | "vaccine" | "health") =>
  ({ diary: t.catDiary, milestone: t.catMilestone, vaccine: t.catVaccine, health: t.catHealth })[c];

/** `#RRGGBB` token at the given opacity, for tinted badges/icon wells. */
export const tint = (hex: string, alpha = 0.16) => hex + Math.round(alpha * 255).toString(16).padStart(2, "0");
