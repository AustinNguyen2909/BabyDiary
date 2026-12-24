const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const INSTALL_PER_HOUR = 5;
const INSTALL_PER_DAY = 20;
const IP_PER_HOUR = 30;

async function hashIp(ip: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ip));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Counts one report against the install and IP limits (fixed windows, in D1).
 * Returns null when allowed, else the seconds until the longest exceeded window ends.
 * The raw IP is never stored: only SHA-256(RATE_SALT + ip).
 */
export async function countReport(db: D1Database, salt: string | undefined, installId: string, ip: string | null, now = Date.now()): Promise<number | null> {
  if (!salt) throw new Error("RATE_SALT is not set");
  const start = (period: number) => Math.floor(now / period) * period;
  const checks = [
    { key: `i:h:${installId}:${start(HOUR)}`, limit: INSTALL_PER_HOUR, period: HOUR },
    { key: `i:d:${installId}:${start(DAY)}`, limit: INSTALL_PER_DAY, period: DAY },
  ];
  if (ip) checks.push({ key: `ip:h:${await hashIp(ip, salt)}:${start(HOUR)}`, limit: IP_PER_HOUR, period: HOUR });

  // slack 0: the window is already full; slack 1: this request's own increment went past the limit.
  const retryAfter = (counts: number[], slack: number): number | null => {
    let retry: number | null = null;
    checks.forEach((c, i) => {
      if (counts[i] >= c.limit + slack) retry = Math.max(retry ?? 0, Math.ceil((start(c.period) + c.period - now) / 1000));
    });
    return retry;
  };
  // Read first: a request that is already over a limit must not burn the other counters (the app retries 429s).
  const rows = (
    await db.prepare(`SELECT key, count FROM rate WHERE key IN (${checks.map(() => "?").join(",")})`).bind(...checks.map((c) => c.key)).all<{ key: string; count: number }>()
  ).results;
  const full = retryAfter(checks.map((c) => rows.find((r) => r.key === c.key)?.count ?? 0), 0);
  if (full !== null) return full;

  const results = await db.batch([
    ...checks.map((c) =>
      db
        .prepare("INSERT INTO rate (key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count")
        .bind(c.key, start(c.period)),
    ),
    db.prepare("DELETE FROM rate WHERE window_start < ?").bind(now - DAY),
  ]);
  // Race: another request may have taken the last slot between the read and the write.
  return retryAfter(checks.map((_, i) => (results[i].results[0] as { count: number }).count), 1);
}
