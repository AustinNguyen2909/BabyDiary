// The stored appearance pick, kept free of native imports so it runs under node --test.
export type ThemeName = "dark" | "light" | "pink";

/** null = no pick yet (also the old "system" value): follow the phone. */
export const parseTheme = (v: string | null | undefined): ThemeName | null => (v === "dark" || v === "light" || v === "pink" ? v : null);
