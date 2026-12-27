import assert from "node:assert/strict";
import { test } from "node:test";
import { babyKey, pickActive, readBabyKey, upsertBaby } from "./babies.ts";
import type { Baby } from "./db.ts";

const b = (id: string, name = id): Baby => ({ id, name, birth_date: "2026-01-01", due_date: null, country: "US", show_leaps: true });

test("upsertBaby appends new, replaces in place", () => {
  const l = [b("a"), b("b")];
  assert.deepEqual(upsertBaby(l, b("c")).map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(upsertBaby(l, b("a", "A2")).map((x) => x.name), ["A2", "b"]);
});

test("pickActive", () => {
  const l = [b("a"), b("b")];
  assert.equal(pickActive(l, "b")?.id, "b");
  assert.equal(pickActive(l, "zzz")?.id, "a");
  assert.equal(pickActive(l, null)?.id, "a");
  assert.equal(pickActive([], "a"), null);
});

const store = (o: Record<string, string>) => ({ getItemSync: (k: string) => o[k] ?? null });
const mig = "0123456789abcdef0123456789abcdef";
const uuid = "123e4567-e89b-42d3-a456-426614174000";

test("per-baby keys: migrated baby falls back to the old key, new key wins", () => {
  assert.equal(readBabyKey(store({ k: "1" }), "k", mig), "1");
  assert.equal(readBabyKey(store({ k: "1", [`k:${mig}`]: "0" }), "k", mig), "0");
  assert.equal(readBabyKey(store({ k: "1" }), "k", uuid), null);
  assert.equal(readBabyKey(store({ [babyKey("k", uuid)]: "1" }), "k", uuid), "1");
});

test("editing or removing a baby that isn't active keeps the active one", () => {
  const l = [b("a"), b("b"), b("c")];
  assert.equal(pickActive(upsertBaby(l, b("c", "C2")), "b")?.id, "b");
  assert.equal(pickActive(l.filter((x) => x.id !== "c"), "b")?.id, "b");
  assert.equal(pickActive(l.filter((x) => x.id !== "b"), "b")?.id, "a");
});
