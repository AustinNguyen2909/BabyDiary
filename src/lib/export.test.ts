import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { unzipSync } from "fflate";
import { buildZip, exportData } from "./export.ts";
import { migrateDb } from "./schema.ts";

test("export data and zip", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = {
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string) { return (raw.prepare(sql).get() as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string) { return raw.prepare(sql).all() as T[]; },
  };
  await migrateDb(db);
  raw.exec(`
    INSERT INTO baby VALUES (1,'Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e2','2026-02-01','diary','later',NULL,'2026-02-01T10:00:00Z');
    INSERT INTO entry VALUES ('e1','2026-01-05','diary','first',NULL,'2026-01-05T10:00:00Z');
    INSERT INTO photo VALUES ('p2','e1','b.jpg',1),('p1','e1','a.jpg',0);
    INSERT INTO audio VALUES ('a1','e1','v.m4a',1000);
    INSERT INTO vaccine_record VALUES ('hepb-1','2026-01-02','e1',NULL);`);
  const data = await exportData(db, new Date("2026-03-01T00:00:00Z"));
  assert.equal(data.baby?.name, "Mia");
  assert.deepEqual(data.entries.map((e) => e.id), ["e1", "e2"]);
  assert.deepEqual(data.photos.map((p) => p.file_name), ["a.jpg", "b.jpg"]);
  assert.equal(data.audio.length, 1);
  assert.equal(data.vaccineRecords.length, 1);

  const a = new Uint8Array([1, 2, 3]);
  const v = new Uint8Array([9, 8]);
  const files = [{ path: "photos/a.jpg", bytes: a }, { path: "audio/v.m4a", bytes: v }];
  const out = unzipSync(buildZip(data, files, ["photos/b.jpg"]));
  assert.deepEqual([...out["photos/a.jpg"]], [1, 2, 3]);
  assert.deepEqual([...out["audio/v.m4a"]], [9, 8]);
  const j = JSON.parse(new TextDecoder().decode(out["data.json"]));
  assert.equal(j.format, "babydiary-export");
  assert.equal(j.photos.length, 2);
  assert.deepEqual(j.missingFiles, ["photos/b.jpg"]);
});
