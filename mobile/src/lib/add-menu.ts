// The add menu (DESIGN.md §5.2): what each level shows, where, and where Back goes. Pure, so it is tested without a device.
import type { IconName } from "../components/ui.tsx";
import type { TKey } from "../i18n/index.ts";
import { HEALTH_KINDS, KIND_ICON, type HealthKind } from "./health.ts";

export type Level = "root" | "health" | "log";
export type State = "closed" | Level;

type Route = { pathname: "/compose" | "/food-entry" | "/growth-entry" } | { pathname: "/health-entry"; params: { kind: HealthKind } };
/** x/y: the button's icon centre from the centre of +, in points (negative y is up). */
export type MenuItem = { id: string; label: TKey; icon: IconName; x: number; y: number } & ({ next: Level } | { to: Route });

export const PLUS = 56; // the + itself
export const SIZE = 52; // icon circle
export const WIDTH = 72; // label
export const HEIGHT = SIZE + 4 + 2 * 16; // circle, gap, two label lines

const LOG_SPOTS = [[-126, -60], [-46, -128], [46, -128], [126, -60]];

export const MENU: Record<Level, MenuItem[]> = {
  root: [
    { id: "add-event", label: "add.event", icon: "pencil", x: -72, y: -88, to: { pathname: "/compose" } },
    { id: "add-health", label: "home.health", icon: "health", x: 72, y: -88, next: "health" },
  ],
  health: [
    { id: "add-log", label: "health.tab.log", icon: "log", x: -104, y: -72, next: "log" },
    { id: "add-foods", label: "health.tab.foods", icon: "food", x: 0, y: -128, to: { pathname: "/food-entry" } },
    { id: "add-growth", label: "health.tab.growth", icon: "growth", x: 104, y: -72, to: { pathname: "/growth-entry" } },
  ],
  log: HEALTH_KINDS.map((kind, i) => ({
    id: `add-log-${kind}`, label: `health.${kind}`, icon: KIND_ICON[kind], x: LOG_SPOTS[i][0], y: LOG_SPOTS[i][1],
    to: { pathname: "/health-entry", params: { kind } },
  })),
};

export const back = (level: Level): State => ({ root: "closed", health: "root", log: "health" } as const)[level];

const REACH = Math.max(...Object.values(MENU).flat().map((i) => Math.abs(i.x)));

/** The offset from +, pulled in when `half` (from + to the nearer screen edge) is too small for the widest level. */
export const place = (item: MenuItem, half: number) => ({ x: item.x * Math.min(1, (half - WIDTH / 2) / REACH), y: item.y });
