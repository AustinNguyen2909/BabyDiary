// The stored appearance pick, kept free of native imports so it runs under node --test.
export const COLOURS = ["orange", "pink", "green"] as const;
export type Colour = (typeof COLOURS)[number];
export type Mode = "dark" | "light";
/** The token set on screen. */
export type ThemeName = `${Mode}-${Colour}`;
/** The stored pick; "auto" follows the phone until the first dark-mode toggle. */
export type ThemeChoice = `${Mode | "auto"}-${Colour}`;

// Values stored before the mode and colour split.
const LEGACY: Record<string, ThemeChoice> = { dark: "dark-orange", light: "light-orange", pink: "light-pink" };
const CHOICE = new RegExp(`^(dark|light|auto)-(${COLOURS.join("|")})$`);

export function parseTheme(v: string | null | undefined): ThemeChoice {
  if (v && Object.hasOwn(LEGACY, v)) return LEGACY[v];
  return v && CHOICE.test(v) ? (v as ThemeChoice) : "auto-orange";
}

export const splitTheme = <M extends string>(v: `${M}-${Colour}`) => v.split("-") as [M, Colour];
