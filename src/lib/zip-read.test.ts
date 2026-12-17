import assert from "node:assert/strict";
import { test } from "node:test";
import { zipSync } from "fflate";
import { crc32, readEntry, readIndex, ZipError, type Reader } from "./zip-read.ts";
import { exportData, writeZip } from "./export.ts";

const bufReader = (b: Uint8Array): Reader => ({ size: b.length, read: async (o, l) => b.subarray(o, o + l) });

test("crc32 known value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("reads stored (MVP) and streamed (current) zips, payloads with zip signatures intact", async () => {
  const payload = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 0x50, 0x4b, 0x07, 0x08, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9]);
  const big = Uint8Array.from({ length: 300_000 }, (_, i) => i % 251);
  const mvp = zipSync({ "a.bin": [payload, { level: 0 }], "b.bin": [big, { level: 0 }] });
  const chunks: Uint8Array[] = [];
  const data = await exportData({ getAllAsync: async () => [] });
  const files = [{ path: "a.bin", read: async () => payload }, { path: "b.bin", read: async () => big }];
  await writeZip(data, files, async (c) => void chunks.push(c));
  for (const zip of [mvp, Buffer.concat(chunks)]) {
    const r = bufReader(zip);
    const idx = await readIndex(r);
    const get = async (n: string) => readEntry(r, idx.find((e) => e.name === n)!);
    assert.deepEqual([...(await get("a.bin"))], [...payload]);
    assert.deepEqual(await get("b.bin"), big);
  }
});

test("rejects garbage, corrupt data, zip64, absurd sizes", async () => {
  await assert.rejects(readIndex(bufReader(new Uint8Array(100))), (e: ZipError) => e.kind === "notZip");
  const zip = zipSync({ "a.bin": [new Uint8Array(50).fill(7), { level: 0 }] });
  const bad = Uint8Array.from(zip);
  bad[40] ^= 1; // a payload byte
  const r = bufReader(bad);
  const [e] = await readIndex(r);
  await assert.rejects(readEntry(r, e), (x: ZipError) => x.kind === "damaged");
  await assert.rejects(readEntry(bufReader(zip), { ...e, size: 2 ** 31, csize: 2 ** 31 }), (x: ZipError) => x.kind === "damaged");
  await assert.rejects(readEntry(bufReader(zip), { ...e, method: 8, csize: 2 ** 31 }), /too big/); // before any allocation
  await assert.rejects(readEntry(bufReader(zip), { ...e, offset: zip.length - 5 }), (x: ZipError) => x.kind === "damaged");
  const z64 = Uint8Array.from(zip);
  new DataView(z64.buffer).setUint32(z64.length - 22 + 16, 0xffffffff, true);
  await assert.rejects(readIndex(bufReader(z64)), (x: ZipError) => x.kind === "damaged");
});
