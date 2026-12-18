import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { unzipSync } from "fflate";
import { exportData, writeZip, type ZipFile } from "./export.ts";
import { migrateDb } from "./schema.ts";

test("export data and zip", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = {
    async execAsync(sql: string) { raw.exec(sql); },
    async getFirstAsync<T>(sql: string, ...p: string[]) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync<T>(sql: string, ...p: string[]) { return raw.prepare(sql).all(...p) as T[]; },
  };
  await migrateDb(db);
  raw.exec(`
    INSERT INTO baby VALUES ('b1','Mia','2026-01-01',NULL,'US',1);
    INSERT INTO entry VALUES ('e2','2026-02-01','diary','later',NULL,'2026-02-01T10:00:00Z','b1');
    INSERT INTO entry VALUES ('e1','2026-01-05','diary','first',NULL,'2026-01-05T10:00:00Z','b1');
    INSERT INTO photo VALUES ('p2','e1','b.jpg',1),('p1','e1','a.jpg',0);
    INSERT INTO audio VALUES ('a1','e1','v.m4a',1000);
    INSERT INTO vaccine_record VALUES ('b1','hepb-1','2026-01-02','e1',NULL);`);
  raw.exec(`
    INSERT INTO baby VALUES ('b2','Leo','2026-02-01',NULL,'VN',0);
    INSERT INTO entry VALUES ('e3','2026-01-05','diary','leo',NULL,'2026-01-05T11:00:00Z','b2');
    INSERT INTO vaccine_record VALUES ('b2','hepb-1','2026-02-02',NULL,NULL);
    INSERT INTO health_log VALUES ('h2','b1','2026-01-06T15:00','symptom',NULL,'cough',NULL),('h1','b1','2026-01-06T09:00','temperature',37.5,NULL,'n');
    INSERT INTO food VALUES ('f2','b1','Pear','2026-07-02',1,'rash'),('f1','b1','Rice','2026-07-01',0,NULL);
    INSERT INTO growth VALUES ('g2','b1','2026-07-02',NULL,520,350,'n'),('g1','b1','2026-07-01',3500,NULL,NULL,NULL);`);
  const data = await exportData(db, new Date("2026-03-01T00:00:00Z"));
  assert.equal(data.version, 2);
  assert.deepEqual(data.babies.map((b) => b.id), ["b1", "b2"]); // insertion order
  assert.deepEqual(data.entries.map((e) => [e.id, e.baby_id]), [["e1", "b1"], ["e3", "b2"], ["e2", "b1"]]);
  assert.deepEqual(data.photos.map((p) => p.file_name), ["a.jpg", "b.jpg"]);
  assert.equal(data.audio.length, 1);
  assert.deepEqual(data.vaccineRecords.map((v) => v.baby_id), ["b1", "b2"]);
  assert.deepEqual(data.growth.map((x) => [x.id, x.weight_g, x.length_mm]), [["g1", 3500, null], ["g2", null, 520]]);
  assert.deepEqual(data.food.map((x) => [x.id, x.reaction]), [["f1", 0], ["f2", 1]]);
  assert.deepEqual(data.healthLog.map((h) => [h.id, h.temp_c]), [["h1", 37.5], ["h2", null]]);

  const zipOf = async (files: ZipFile[], write?: (c: Uint8Array) => Promise<void>, onProgress?: (d: number, t: number) => void) => {
    const chunks: Uint8Array[] = [];
    await writeZip(data, files, write ?? (async (c) => void chunks.push(c)), onProgress);
    return Buffer.concat(chunks);
  };
  const file = (path: string, bytes: number[]): ZipFile => ({ path, read: async () => new Uint8Array(bytes) });
  const sig = [0x50, 0x4b, 0x07, 0x08, 0x50, 0x4b, 0x03, 0x04, 7];
  const progress: [number, number][] = [];
  const zip = await zipOf(
    [file("photos/a.jpg", sig), file("audio/v.m4a", [9, 8]), { path: "photos/b.jpg", read: async () => { throw new Error("gone"); } }],
    undefined,
    (d, t) => progress.push([d, t]),
  );
  const out = unzipSync(zip);
  assert.deepEqual([...out["photos/a.jpg"]], sig);
  assert.deepEqual([...out["audio/v.m4a"]], [9, 8]);
  assert.equal(out["photos/b.jpg"], undefined);
  const j = JSON.parse(new TextDecoder().decode(out["data.json"]));
  assert.equal(j.format, "babydiary-export");
  assert.equal(j.photos.length, 2);
  assert.deepEqual(j.missingFiles, ["photos/b.jpg"]);
  assert.deepEqual(progress, [[0, 3], [1, 3], [2, 3], [3, 3]]);

  // bounded memory: a file is read only after every chunk of the previous one was written
  const log: string[] = [];
  const probe = (path: string): ZipFile => ({ path, read: async () => (log.push(`read ${path}`), new Uint8Array([1, 2, 3])) });
  await zipOf([probe("photos/1"), probe("photos/2")], async () => {
    await new Promise((r) => setTimeout(r, 5));
    log.push("write");
  });
  const second = log.indexOf("read photos/2");
  assert.ok(log.indexOf("read photos/1") < log.indexOf("write"));
  assert.ok(second > 0 && log.slice(0, second).filter((x) => x === "write").length >= 1);
  assert.ok(log.slice(log.indexOf("read photos/1") + 1, second).every((x) => x === "write"));

  // a write failure rejects the whole export
  await assert.rejects(zipOf([file("photos/a.jpg", [1])], async () => { throw new Error("disk full"); }), /disk full/);
});
