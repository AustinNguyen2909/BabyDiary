import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { saveEntry } from "./db.ts";
import { clearDraft, decideDraft, draftOwner, DRAFT_KEY, parseDraft, unreferenced, worthKeeping, writeDraft, type Content, type Draft } from "./draft.ts";
import { migrateDb } from "./schema.ts";

const P1 = "11111111-1111-1111-1111-111111111111.jpg";
const P2 = "22222222-2222-2222-2222-222222222222.jpg";
const A1 = "33333333-3333-3333-3333-333333333333.m4a";

const empty: Content = { date: "2026-03-01", category: "diary", tag: null, note: "", photos: [], voice: null };
const draft = (o: Partial<Draft> = {}): Draft => ({ ...empty, v: 1, entryId: "e1", isNew: true, babyId: null, added: { photos: [], audio: [] }, note: "hi", ...o });

function store(initial: string | null = null) {
  let v = initial;
  return {
    get: () => v,
    getItemSync: (k: string) => (k === DRAFT_KEY ? v : null),
    setItemSync: (_k: string, x: string) => void (v = x),
    removeItemSync: () => void (v = null),
  };
}

test("parseDraft: good, bad JSON, wrong shape, partial lists", () => {
  const d = draft({ photos: [P1], voice: { name: A1, durationMs: 5000 }, added: { photos: [P1], audio: [A1] } });
  assert.deepEqual(parseDraft(JSON.stringify(d)), d);
  assert.equal(parseDraft(null), null);
  assert.equal(parseDraft("{nope"), null);
  assert.equal(parseDraft("[]"), null);
  assert.equal(parseDraft(JSON.stringify({ ...d, v: 2 })), null);
  assert.equal(parseDraft(JSON.stringify({ ...d, date: "2026-02-31" })), null);
  assert.equal(parseDraft(JSON.stringify({ ...d, category: "x" })), null);
  assert.equal(parseDraft(JSON.stringify({ ...d, note: 3 })), null);
  // junk inside lists is dropped, a path-like name never survives, missing parts get defaults
  const p = parseDraft(JSON.stringify({ ...d, photos: [P1, "../x.jpg", 4], voice: { name: "a/b.m4a", durationMs: 1 }, added: undefined }));
  assert.deepEqual(p?.photos, [P1]);
  assert.equal(p?.voice, null);
  assert.deepEqual(p?.added, { photos: [], audio: [] });
});

test("worthKeeping: new entry", () => {
  assert.equal(worthKeeping(empty, null), false);
  assert.equal(worthKeeping({ ...empty, date: "2026-02-01", category: "health" }, null), false); // date/category alone is not enough
  assert.equal(worthKeeping({ ...empty, note: "  " }, null), false);
  assert.equal(worthKeeping({ ...empty, note: "x" }, null), true);
  assert.equal(worthKeeping({ ...empty, photos: [P1] }, null), true);
  assert.equal(worthKeeping({ ...empty, voice: { name: A1, durationMs: 1 } }, null), true);
});

test("worthKeeping: edit compares with the saved entry, back to unchanged is not kept", () => {
  const saved: Content = { ...empty, note: "a", photos: [P1], voice: { name: A1, durationMs: 9 } };
  assert.equal(worthKeeping({ ...saved }, saved), false);
  assert.equal(worthKeeping({ ...saved, note: "a " }, saved), false);
  assert.equal(worthKeeping({ ...saved, note: "b" }, saved), true);
  assert.equal(worthKeeping({ ...saved, date: "2026-03-02" }, saved), true);
  assert.equal(worthKeeping({ ...saved, category: "health" }, saved), true);
  assert.equal(worthKeeping({ ...saved, photos: [] }, saved), true);
  assert.equal(worthKeeping({ ...saved, photos: [P2] }, saved), true);
  assert.equal(worthKeeping({ ...saved, voice: null }, saved), true);
  assert.equal(worthKeeping({ ...saved, tag: "Sat up" }, saved), false); // a tag outside Milestone is not saved, so it is no change
  assert.equal(worthKeeping({ ...saved, category: "milestone", tag: "Sat up" }, { ...saved, category: "milestone" }), true);
});

test("writeDraft writes, or removes the slot once the content is not worth keeping", () => {
  const s = store();
  assert.equal(writeDraft(s, draft(), null), "written");
  assert.equal(parseDraft(s.get())?.note, "hi");
  assert.equal(writeDraft(s, draft({ note: "" }), null), "removed");
  assert.equal(s.get(), null);
});

test("writeDraft never overwrites another entry's draft", () => {
  const other = JSON.stringify(draft({ entryId: "other", note: "keep me" }));
  const s = store(other);
  assert.equal(writeDraft(s, draft(), null), "refused");
  assert.equal(s.get(), other);
  assert.equal(writeDraft(s, draft({ note: "" }), null), "removed"); // nothing to keep: also leaves the other slot alone
  assert.equal(s.get(), other);
  const bad = store("garbage"); // an unreadable slot is replaced
  assert.equal(writeDraft(bad, draft(), null), "written");
});

test("clearDraft only clears the slot of the same entry id", () => {
  const s = store(JSON.stringify(draft()));
  clearDraft(s, "other");
  assert.notEqual(s.get(), null);
  clearDraft(s, "e1");
  assert.equal(s.get(), null);
  const g = store("garbage");
  clearDraft(g, "e1");
  assert.equal(g.get(), "garbage");
});

test("parseDraft babyId: kept, or null for older drafts", () => {
  const d = draft({ babyId: "b1" });
  assert.equal(parseDraft(JSON.stringify(d))?.babyId, "b1");
  const { babyId: _, ...old } = d;
  assert.equal(parseDraft(JSON.stringify(old))?.babyId, null);
  assert.equal(parseDraft(JSON.stringify({ ...d, babyId: 5 }))?.babyId, null);
});

test("decideDraft: a new entry for another baby asks, same baby restores", () => {
  const newD = draft({ isNew: true });
  assert.equal(decideDraft(newD, null, null, "A", "A"), "restore");
  assert.equal(decideDraft(newD, null, null, "A", "B"), "choice");
  assert.equal(decideDraft(newD, "e1", null, "A", "B"), "restore"); // exactly the entry the draft is for
  assert.equal(decideDraft(newD, null, draft().date ? ({ ...empty } as Content) : null, "A", "B"), "stale");
});

test("draftOwner: named baby, else the first", () => {
  const bs = [{ id: "a" }, { id: "b" }] as any[];
  assert.equal(draftOwner(draft({ babyId: "b" }), bs)?.id, "b");
  assert.equal(draftOwner(draft({ babyId: null }), bs)?.id, "a");
  assert.equal(draftOwner(draft({ babyId: "gone" }), bs)?.id, "a");
});

test("decideDraft table", () => {
  const newD = draft();
  const editD = draft({ entryId: "e2", isNew: false, note: "changed" });
  const there: Content = { ...empty, note: "saved" }; // an entry that exists
  assert.equal(decideDraft(null, null, null), "none");
  assert.equal(decideDraft(null, "e2", there), "none");
  assert.equal(decideDraft(newD, null, null), "restore"); // new / new
  assert.equal(decideDraft(newD, "e9", null), "choice"); // new draft, asked to edit another entry
  assert.equal(decideDraft(newD, null, there), "stale"); // the save went through
  assert.equal(decideDraft(newD, "e1", there), "stale");
  assert.equal(decideDraft(editD, "e2", there), "restore"); // same entry
  assert.equal(decideDraft(editD, "e3", there), "choice");
  assert.equal(decideDraft(editD, null, there), "choice"); // edit draft, asked for a new entry
  assert.equal(decideDraft(editD, "e2", null), "restore"); // its entry is gone: a new-entry draft, text kept
  assert.equal(decideDraft(editD, null, null), "restore");
  assert.equal(decideDraft(editD, "e3", null), "choice");
  // an edit draft equal to its saved entry: the edit was saved, the app died before the slot was cleared
  assert.equal(decideDraft({ ...editD, note: "saved" }, "e2", there), "stale");
  assert.equal(decideDraft({ ...editD, note: "saved" }, null, there), "stale");
});

test("unreferenced never returns a file a photo or audio row uses", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = {
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) {
      return (raw.prepare(sql).get(...p) as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, ...p: (string | number | null)[]) {
      return raw.prepare(sql).all(...p) as T[];
    },
    async runAsync(sql: string, ...p: (string | number | null)[]) {
      return raw.prepare(sql).run(...p);
    },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec("BEGIN");
      try {
        await fn();
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
  await migrateDb(db);
  raw.exec("INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1)");
  await saveEntry(db, "b1", { id: "e1", date: "2026-03-01", category: "diary", note: "n", milestone_tag: null, photos: [P1], audio: { file_name: A1, duration_ms: 1 } }, ["r1"], "r2");
  const loose = "44444444-4444-4444-4444-444444444444.jpg";
  assert.deepEqual(await unreferenced(db, { photos: [P1, P2, P2, loose], audio: [A1, "55555555-5555-5555-5555-555555555555.m4a"] }), {
    photos: [P2, loose],
    audio: ["55555555-5555-5555-5555-555555555555.m4a"],
  });
  assert.deepEqual(await unreferenced(db, { photos: [], audio: [] }), { photos: [], audio: [] });
  // a failing query deletes nothing
  const broken = { getAllAsync: async () => Promise.reject(new Error("db")) } as never;
  assert.deepEqual(await unreferenced(broken, { photos: [P2], audio: [] }), { photos: [], audio: [] });
});
