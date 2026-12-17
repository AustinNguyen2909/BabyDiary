// Pure helpers for the baby list and per-baby kv keys (no native imports, runs under node --test).
import type { Baby } from "./db.ts";

export const ACTIVE_KEY = "baby:active";

/** Adds b, or replaces the baby with the same id keeping its position. */
export const upsertBaby = (list: Baby[], b: Baby): Baby[] => (list.some((x) => x.id === b.id) ? list.map((x) => (x.id === b.id ? b : x)) : [...list, b]);

/** The stored id if it is in the list, else the first baby. */
export const pickActive = (list: Baby[], storedId: string | null): Baby | null => list.find((b) => b.id === storedId) ?? list[0] ?? null;

type Store = { getItemSync(k: string): string | null };

const MIGRATED_ID = /^[0-9a-f]{32}$/; // migration 2 gives the schema v1 baby a dashless hex id; every later baby has a dashed UUID

/** Per-baby kv value. The migrated baby may still read the pre-v2 key, but only while the new key is absent. */
export function readBabyKey(store: Store, oldKey: string, babyId: string): string | null {
  const v = store.getItemSync(`${oldKey}:${babyId}`);
  if (v !== null) return v;
  return MIGRATED_ID.test(babyId) ? store.getItemSync(oldKey) : null;
}
export const babyKey = (oldKey: string, babyId: string) => `${oldKey}:${babyId}`;
