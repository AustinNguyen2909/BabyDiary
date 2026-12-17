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
  const data = await exportData({ getAllAsync: async () => [] }, 'b1');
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
  await assert.rejects(readIndex(bufReader(z64)), (x: ZipError) => x.kind === "damaged"); // sentinel, no locator
});

async function manyFiles(total: number) {
  const chunks: Uint8Array[] = [];
  const files = Array.from({ length: total - 1 }, (_, i) => ({ path: `f${i}`, read: async () => new Uint8Array([i & 255]) }));
  await writeZip(await exportData({ getAllAsync: async () => [] }, 'b1'), files, async (c) => void chunks.push(c));
  return bufReader(Buffer.concat(chunks));
}

for (const total of [65_535, 65_536]) {
  test(`reads ${total} entries (${total === 65_535 ? "classic" : "ZIP64"} end record)`, async () => {
    const r = await manyFiles(total);
    const idx = await readIndex(r);
    assert.equal(idx.length, total);
    assert.equal(idx[total - 1].name, "data.json");
    assert.equal(idx[total - 2].name, `f${total - 2}`);
    assert.deepEqual([...(await readEntry(r, idx[total - 2]))], [(total - 2) & 255]);
    assert.ok(JSON.parse(new TextDecoder().decode(await readEntry(r, idx[total - 1]))));
  });
}

const OFF = 5 * 2 ** 32 + 123; // entry data starts past 4 GB
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };
const u16 = (n: number) => new Uint8Array([n & 255, n >> 8]);
const u64b = (n: number) => Uint8Array.from([...u32(n % 2 ** 32), ...u32(Math.floor(n / 2 ** 32))]);
const cat = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));

/** One stored entry "big.bin" at OFF. Hooks let a test break the ZIP64 parts. */
function bigZip(o: { extra?: Uint8Array; locOffset?: number; locSig?: number; z64Sig?: number; sentinelOffset?: number } = {}) {
  const body = new TextEncoder().encode("hello zip64");
  const name = new TextEncoder().encode("big.bin");
  const local = cat(u32(0x04034b50), u16(45), u16(0), u16(0), u16(0), u16(0), u32(0), u32(0), u32(0), u16(name.length), u16(0), name, body);
  const extra = o.extra ?? cat(u16(1), u16(8), u64b(OFF));
  const cd = cat(u32(0x02014b50), u16(45), u16(45), u16(0), u16(0), u16(0), u16(0), u32(crc32(body)), u32(body.length), u32(body.length),
    u16(name.length), u16(extra.length), u16(0), u16(0), u16(0), u32(0), u32(o.sentinelOffset ?? 0xffffffff), name, extra);
  const cdPos = OFF + local.length;
  const z64Pos = cdPos + cd.length;
  const z64 = cat(u32(o.z64Sig ?? 0x06064b50), u64b(44), u16(45), u16(45), u32(0), u32(0), u64b(1), u64b(1), u64b(cd.length), u64b(cdPos));
  const loc = cat(u32(o.locSig ?? 0x07064b50), u32(0), u64b(o.locOffset ?? z64Pos), u32(1));
  const eocd = cat(u32(0x06054b50), u16(0xffff), u16(0xffff), u16(0xffff), u16(0xffff), u32(0xffffffff), u32(0xffffffff), u16(0));
  const tail = cat(local, cd, z64, loc, eocd);
  const r: Reader = { size: OFF + tail.length, read: async (off, len) => { // zeros below OFF, the real tail from OFF
    const out = new Uint8Array(len);
    if (off + len > OFF) out.set(tail.subarray(Math.max(0, off - OFF), off + len - OFF), Math.max(0, OFF - off));
    return out;
  } };
  return { r, body };
}

test("reads an entry past 4 GB through ZIP64 records and extra field", async () => {
  const { r, body } = bigZip();
  const [e] = await readIndex(r);
  assert.equal(e.offset, OFF);
  assert.deepEqual(await readEntry(r, e), body);
});

test("damaged ZIP64 structures are rejected", async () => {
  const damaged = (x: ZipError) => x.kind === "damaged";
  await assert.rejects(readIndex(bigZip({ locOffset: 2 ** 40 }).r), damaged); // out of bounds
  await assert.rejects(readIndex(bigZip({ locOffset: 0 }).r), damaged); // wrong signature
  await assert.rejects(readIndex(bigZip({ z64Sig: 0x12345678 }).r), damaged);
  await assert.rejects(readIndex(bigZip({ extra: new Uint8Array(0) }).r), damaged); // sentinel, no extra
  await assert.rejects(readIndex(bigZip({ extra: cat(u16(7), u16(2), u16(0)) }).r), damaged); // no id 1
  await assert.rejects(readIndex(bigZip({ extra: cat(u16(1), u16(4), u32(1)) }).r), damaged); // too short
  await assert.rejects(readIndex(bigZip({ extra: cat(u16(1), u16(8), u64b(2 ** 53)) }).r), damaged); // above MAX_SAFE_INTEGER
  await assert.rejects(readIndex(bigZip({ extra: cat(u16(1), u16(200), u64b(OFF)) }).r), damaged); // length beyond own extra
});
