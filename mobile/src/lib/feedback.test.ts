import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { backoffMs, buildReport, enqueue, flushOutbox, recentReports, validate, type Deps, type Form } from "./feedback.ts";
import { migrateDb } from "./schema.ts";

type P = (string | number | null)[];
async function open() {
  const raw = new DatabaseSync(":memory:");
  const db = {
    raw,
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string, ...p: P) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string, ...p: P) { return raw.prepare(sql).all(...p) as T[]; },
    async runAsync(sql: string, ...p: P) { return raw.prepare(sql).run(...p); },
  };
  await migrateDb(db);
  return db;
}
const ID = "11111111-1111-4111-8111-111111111111";
const form: Form = { kind: "problem", title: "T", body: "B", steps: "", email: "" };
const report = buildReport(form, ID);
const res = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => ({
  status, json: async () => body, headers: { get: (n: string) => headers[n] ?? null },
});

function setup(responses: (() => any)[], db: Awaited<ReturnType<typeof open>>) {
  const calls: { url: string; method: string }[] = [];
  const deleted: string[] = [];
  let t = 1_000_000;
  const deps: Deps = {
    db,
    fetch: async (url, init) => { calls.push({ url, method: init.method }); const r = responses.shift()!; return r(); },
    readFile: () => "bytes",
    deleteFile: (p) => void deleted.push(p),
    now: () => t,
  };
  return { deps, calls, deleted, advance: (ms: number) => (t += ms) };
}

test("validation counts code points and mirrors the server limits", () => {
  assert.deepEqual(validate(form), []);
  assert.deepEqual(validate({ ...form, title: "  ", body: "" }), ["title", "body"]);
  assert.deepEqual(validate({ ...form, title: "😀".repeat(120) }), []);
  assert.deepEqual(validate({ ...form, title: "😀".repeat(121) }), ["title"]);
  assert.deepEqual(validate({ ...form, body: "a".repeat(2001) }), ["body"]);
  assert.deepEqual(validate({ ...form, email: "nope" }), ["email"]);
  assert.deepEqual(validate({ ...form, kind: "feature", steps: "x".repeat(5000) }), []); // steps only apply to problems
});

test("buildReport leaves out empty optionals and steps for a feature", () => {
  const r = buildReport({ ...form, kind: "feature", steps: "x", email: " a@b.co " }, ID, { app: "1.0.0", os: "ios", osVersion: "18", lang: "en", theme: "dusk", babies: 1, entries: 0, build: "" });
  assert.equal(r.steps, undefined);
  assert.equal(r.email, "a@b.co");
  assert.deepEqual(Object.keys(r.device!).sort(), ["app", "babies", "entries", "lang", "os", "osVersion", "theme"]);
});

test("201 marks sent with the code and uploads the screenshot", async () => {
  const db = await open();
  const s = setup([() => res(201, { id: ID, code: "BD-7K2Q" }), () => res(204)], db);
  await enqueue(db, report, "/f/a.jpg", 1_000_000);
  await flushOutbox(s.deps);
  const [row] = await recentReports(db);
  assert.equal(row.status, "sent");
  assert.equal(row.code, "BD-7K2Q");
  assert.equal(row.screenshot_path, null);
  assert.deepEqual(s.deleted, ["/f/a.jpg"]);
  assert.deepEqual(s.calls.map((c) => c.method), ["POST", "PUT"]);
});

test("a flush called while another runs still sends a report added in between", async () => {
  const db = await open();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const s = setup([async () => { await gate; return res(503); }, () => res(201, { id: ID, code: "BD-2222" })], db);
  await enqueue(db, report, null, 1_000_000);
  const first = flushOutbox(s.deps); // held on the first POST
  await new Promise((r) => setImmediate(r));
  const id = await enqueue(db, report, null, 1_000_000);
  const second = flushOutbox(s.deps);
  release();
  await Promise.all([first, second]);
  const row = await db.getFirstAsync<{ code: string | null }>("SELECT code FROM outbox WHERE id = ?", id);
  assert.equal(row?.code, "BD-2222");
});

test("400 fails the report and drops the screenshot", async () => {
  const db = await open();
  const s = setup([() => res(400)], db);
  await enqueue(db, report, "/f/a.jpg", 1_000_000);
  await flushOutbox(s.deps);
  const [row] = await recentReports(db);
  assert.equal(row.status, "failed");
  assert.deepEqual(s.deleted, ["/f/a.jpg"]);
});

test("429 honours Retry-After, 5xx and network errors back off with growing delay", async () => {
  const db = await open();
  const s = setup([() => res(429, {}, { "Retry-After": "7200" }), () => res(503), () => { throw new Error("offline"); }], db);
  await enqueue(db, report, null, 1_000_000);
  await flushOutbox(s.deps);
  let [row] = await recentReports(db);
  assert.equal(row.status, "pending");
  assert.equal(row.next_attempt_at, 1_000_000 + 7_200_000);
  s.advance(7_200_000);
  await flushOutbox(s.deps);
  [row] = await recentReports(db);
  assert.equal(row.next_attempt_at, 1_000_000 + 7_200_000 + backoffMs(2));
  s.advance(10 * 3_600_000);
  await flushOutbox(s.deps);
  [row] = await recentReports(db);
  assert.equal(row.attempts, 3);
  assert.ok(backoffMs(3) > backoffMs(2) && backoffMs(9) === backoffMs(5));
  // not due yet: no call
  const before = s.calls.length;
  await flushOutbox(s.deps);
  assert.equal(s.calls.length, before);
});

test("screenshot 409 keeps the report sent and drops the file", async () => {
  const db = await open();
  const s = setup([() => res(201, { id: ID, code: "BD-AAAA" }), () => res(409)], db);
  await enqueue(db, report, "/f/a.jpg", 1_000_000);
  await flushOutbox(s.deps);
  const [row] = await recentReports(db);
  assert.equal(row.status, "sent");
  assert.equal(row.screenshot_path, null);
});

test("screenshot retryable failure retries within the hour, then gives up", async () => {
  const db = await open();
  const s = setup([() => res(201, { id: ID, code: "BD-AAAA" }), () => res(500), () => res(500), () => res(500)], db);
  await enqueue(db, report, "/f/a.jpg", 1_000_000);
  await flushOutbox(s.deps);
  let [row] = await recentReports(db);
  assert.equal(row.screenshot_path, "/f/a.jpg");
  s.advance(60_000);
  await flushOutbox(s.deps);
  s.advance(5 * 60_000);
  await flushOutbox(s.deps); // next retry would be 30 min later: 1 + 5 + 30 min is still inside, so scheduled
  [row] = await recentReports(db);
  assert.equal(row.screenshot_path, "/f/a.jpg");
  s.advance(30 * 60_000);
  await flushOutbox(s.deps); // next would be 2 h later: past the window
  [row] = await recentReports(db);
  assert.equal(row.screenshot_path, null);
  assert.equal(row.status, "sent");
});

test("outbox is not in the export or restore table lists", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["export.ts", "restore.ts"]) assert.ok(!/outbox/.test(readFileSync(new URL(`./${f}`, import.meta.url), "utf8")), f);
});
