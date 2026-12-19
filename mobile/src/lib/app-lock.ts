export const LOCK_AFTER_MS = 60_000;

/** Lock when the app returns after >= 60 s in the background (the photo picker / share sheet never reach `background` for long). */
export function shouldLock(backgroundAt: number | null, now: number, enabled: boolean): boolean {
  return enabled && backgroundAt !== null && now - backgroundAt >= LOCK_AFTER_MS;
}
