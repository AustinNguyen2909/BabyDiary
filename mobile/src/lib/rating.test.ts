import assert from "node:assert/strict";
import { test } from "node:test";
import { askForRating, newRun, ratingKey, type Moment } from "./rating.ts";

const setup = ({ available = true, active = true } = {}) => {
  const m = new Map<string, string>();
  const s = {
    m,
    asks: 0,
    deps: {
      store: { getItemSync: (k: string) => m.get(k) ?? null, setItemSync: (k: string, v: string) => void m.set(k, v) },
      review: { isAvailableAsync: async () => available, requestReview: async () => void s.asks++ },
      active: () => active,
    },
  };
  return s;
};
const entries = (n: number, edit = false): Moment => ({ kind: "entries", edit, count: async () => n });
const book: Moment = { kind: "book" };

test("asks from the 10th entry, not below", async () => {
  for (const [n, asks] of [[9, 0], [10, 1], [11, 1]]) {
    const s = setup();
    await askForRating(entries(n), s.deps, newRun());
    assert.equal(s.asks, asks, `${n} entries`);
  }
});

test("an edit does not trigger", async () => {
  const s = setup();
  await askForRating(entries(20, true), s.deps, newRun());
  assert.equal(s.asks, 0);
});

test("once per moment ever, once per app run", async () => {
  const s = setup();
  const run = newRun();
  await Promise.all([askForRating(entries(10), s.deps, run), askForRating(book, s.deps, run)]);
  assert.equal(s.asks, 1);
  assert.equal(s.m.size, 1); // the other moment is still unused
  await askForRating(entries(12), s.deps, newRun());
  await askForRating(book, s.deps, newRun());
  assert.equal(s.asks, 2);
  await askForRating(book, s.deps, newRun());
  assert.equal(s.asks, 2);
});

test("never after an error in this run", async () => {
  const s = setup();
  await askForRating(book, s.deps, { asked: false, errored: true });
  assert.equal(s.asks, 0);
  assert.equal(s.m.size, 0);
});

test("unavailable or backgrounded: no ask, moment stays unused", async () => {
  for (const s of [setup({ available: false }), setup({ active: false })]) {
    await askForRating(book, s.deps, newRun());
    assert.equal(s.asks, 0);
    assert.equal(s.m.has(ratingKey("book")), false);
  }
});

test("a throwing store or count means no ask and no throw", async () => {
  const fail = () => {
    throw new Error("broken");
  };
  const s = setup();
  await askForRating(book, { ...s.deps, store: { getItemSync: fail, setItemSync: fail } }, newRun());
  await askForRating(book, { ...s.deps, store: { getItemSync: () => null, setItemSync: fail } }, newRun());
  await askForRating({ kind: "entries", edit: false, count: async () => fail() }, s.deps, newRun());
  assert.equal(s.asks, 0);
});
