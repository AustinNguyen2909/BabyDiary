import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { backupDue, LAST_EXPORT_KEY, SNOOZED_KEY } from "./backup-reminder.ts";
import { migrateDb } from "./schema.ts";

const NOW = new Date(2026, 5, 15, 12, 0, 0); // local noon
const ago = (days: number) => new Date(NOW.getTime() - days * 86400000).toISOString();

async function setup(createdAt: string[], kv: Record<string, string> = {}) {
  const raw = new DatabaseSync(":memory:");
  const db = {
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string, ...p: string[]) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string, ...p: string[]) { return raw.prepare(sql).all(...p) as T[]; },
    async runAsync(sql: string, ...p: string[]) { return raw.prepare(sql).run(...p); },
    async withTransactionAsync(fn: () => Promise<void>) { await fn(); },
  };
  await migrateDb(db);
  for (const c of createdAt) raw.prepare("INSERT INTO entry (id, date, category, note, created_at) VALUES (?, '2026-01-01', 'diary', '', ?)").run(randomUUID(), c);
  const store = { getItemSync: (k: string) => kv[k] ?? null };
  return { db, store };
}
const many = (n: number, at: string) => Array<string>(n).fill(at);

test("needs 10 new entries since the last export", async () => {
  const kv = { [LAST_EXPORT_KEY]: ago(40) };
  const a = await setup(many(9, ago(5)), kv);
  assert.equal(await backupDue(a.db, a.store, NOW), null);
  const b = await setup(many(10, ago(5)), kv);
  assert.deepEqual(await backupDue(b.db, b.store, NOW), { count: 10, lastExport: ago(40) });
});

test("needs 30 days since the last export", async () => {
  const entries = many(10, ago(1));
  const a = await setup(entries, { [LAST_EXPORT_KEY]: ago(29) });
  assert.equal(await backupDue(a.db, a.store, NOW), null);
  const b = await setup(entries, { [LAST_EXPORT_KEY]: ago(30) });
  assert.ok(await backupDue(b.db, b.store, NOW));
});

test("entries older than the last export do not count", async () => {
  const s = await setup([...many(9, ago(5)), ...many(5, ago(50))], { [LAST_EXPORT_KEY]: ago(40) });
  assert.equal(await backupDue(s.db, s.store, NOW), null);
});

test("never exported: counts all, measures from the oldest entry", async () => {
  const a = await setup([...many(9, ago(5)), ago(29)]);
  assert.equal(await backupDue(a.db, a.store, NOW), null);
  const b = await setup([...many(9, ago(5)), ago(30)]);
  assert.deepEqual(await backupDue(b.db, b.store, NOW), { count: 10, lastExport: null });
});

test("unparsable last export counts as never exported", async () => {
  const s = await setup([...many(9, ago(5)), ago(30)], { [LAST_EXPORT_KEY]: "garbage" });
  assert.equal((await backupDue(s.db, s.store, NOW))?.lastExport, null);
});

test("unparsable oldest created_at is not due, no crash", async () => {
  const s = await setup([...many(10, "not a date")]);
  assert.equal(await backupDue(s.db, s.store, NOW), null);
});

test("snooze hides for 30 days", async () => {
  const entries = [...many(9, ago(5)), ago(60)];
  const a = await setup(entries, { [SNOOZED_KEY]: "2026-05-17" }); // 29 days
  assert.equal(await backupDue(a.db, a.store, NOW), null);
  const b = await setup(entries, { [SNOOZED_KEY]: "2026-05-16" }); // 30 days
  assert.ok(await backupDue(b.db, b.store, NOW));
});

test("a future snooze does not hide the card", async () => {
  const s = await setup([...many(9, ago(5)), ago(60)], { [SNOOZED_KEY]: "2027-01-01" });
  assert.ok(await backupDue(s.db, s.store, NOW));
});

test("a future last export is not due", async () => {
  const s = await setup(many(20, ago(5)), { [LAST_EXPORT_KEY]: new Date(NOW.getTime() + 86400000).toISOString() });
  assert.equal(await backupDue(s.db, s.store, NOW), null);
});

test("no entries", async () => {
  const s = await setup([]);
  assert.equal(await backupDue(s.db, s.store, NOW), null);
});
