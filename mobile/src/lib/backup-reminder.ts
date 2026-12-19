import { daysBetween, todayISO } from "./age.ts";

export const MIN_NEW_ENTRIES = 10;
export const MIN_DAYS = 30;
export const LAST_EXPORT_KEY = "backup:lastExport";
export const SNOOZED_KEY = "backup:snoozed";

type Db = { getFirstAsync<T>(sql: string, ...p: string[]): Promise<T | null> };
type Store = { getItemSync(key: string): string | null };

export type BackupDue = { count: number; lastExport: string | null };

const daysSince = (ms: number, now: Date) => daysBetween(todayISO(new Date(ms)), todayISO(now));

/** The card's data, or null when no reminder is due. A bad or future stored value never shows the card forever or throws. */
export async function backupDue(db: Db, store: Store, now = new Date()): Promise<BackupDue | null> {
  const snoozed = store.getItemSync(SNOOZED_KEY);
  if (snoozed && /^\d{4}-\d{2}-\d{2}$/.test(snoozed)) {
    const d = daysBetween(snoozed, todayISO(now));
    if (d >= 0 && d < MIN_DAYS) return null;
  }
  const stored = store.getItemSync(LAST_EXPORT_KEY);
  const lastMs = stored ? Date.parse(stored) : NaN;
  const exported = !Number.isNaN(lastMs);
  if (exported && lastMs > now.getTime()) return null; // clock moved back: treat as exported just now
  // created_at is written with toISOString, so the strings compare like instants.
  const row = exported
    ? await db.getFirstAsync<{ c: number; oldest: string | null }>("SELECT COUNT(*) c, NULL oldest FROM entry WHERE created_at > ?", new Date(lastMs).toISOString())
    : await db.getFirstAsync<{ c: number; oldest: string | null }>("SELECT COUNT(*) c, MIN(created_at) oldest FROM entry");
  const count = row?.c ?? 0;
  if (count < MIN_NEW_ENTRIES) return null;
  const sinceMs = exported ? lastMs : Date.parse(row?.oldest ?? "");
  if (Number.isNaN(sinceMs) || daysSince(sinceMs, now) < MIN_DAYS) return null;
  return { count, lastExport: exported ? new Date(lastMs).toISOString() : null };
}
