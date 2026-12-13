import data from "../content/weeks.json" with { type: "json" };

export type FocusCard = { id: string; category: "safety_care" | "play_connection" | "health_routine"; title: string; preview: string; detail: string };
export type WeekWindow = {
  fromWeek: number;
  toWeek: number;
  phase: { isLeapWindow: boolean; title: string; summary: string; notice: string[]; support: string[] };
  focusCards: FocusCard[];
};

export const windows = data as WeekWindow[];

export function weekContent(week: number): WeekWindow | null {
  // shortcut: no content after week 52; add toddler windows (53–104) when post-MVP content is written
  return windows.find((w) => week >= w.fromWeek && week <= w.toWeek) ?? null;
}
