import type { TKey } from "../i18n/index.ts";
import { earliestEntryDate } from "./calendar.ts";

/** Stored value (English, also the testID slug) and its display key. */
export const MILESTONES: { tag: string; key: TKey }[] = [
  { tag: "First smile", key: "milestone.firstSmile" },
  { tag: "Rolled over", key: "milestone.rolledOver" },
  { tag: "Sat up", key: "milestone.satUp" },
  { tag: "First tooth", key: "milestone.firstTooth" },
  { tag: "Crawled", key: "milestone.crawled" },
  { tag: "First word", key: "milestone.firstWord" },
  { tag: "First steps", key: "milestone.firstSteps" },
  { tag: "First solids", key: "milestone.firstSolids" },
];

export const canSave = (note: string, photoCount: number, hasVoice: boolean, dateOk: boolean) =>
  dateOk && (note.trim() !== "" || photoCount > 0 || hasVoice);

/** 83000 -> "1:23" */
export const formatDuration = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Files stored this session that the saved entry doesn't reference. */
export const unsavedFiles = (stored: string[], kept: string[]) => stored.filter((f) => !kept.includes(f));

/** "YYYY-MM-DD" to a local-midnight Date; null if malformed or not a real calendar day. */
export const parseISO = (iso: string | undefined) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
};

/** Babies an entry dated `iso` can also be saved for: not its own, and `iso` is within its earliest entry date. */
export const twinsFor = <B extends { id: string; birth_date: string }>(babies: B[], ownId: string, iso: string) => babies.filter((b) => b.id !== ownId && iso >= earliestEntryDate(b.birth_date));
