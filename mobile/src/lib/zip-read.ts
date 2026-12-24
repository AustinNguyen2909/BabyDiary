import { inflateSync } from "fflate";

export type Reader = { size: number; read(offset: number, length: number): Promise<Uint8Array> };
export type ZipEntry = { name: string; method: number; crc: number; csize: number; size: number; offset: number };

/** "notZip": no end-of-central-directory record. "damaged": it exists but something does not add up. */
export class ZipError extends Error {
  kind: "notZip" | "damaged";
  constructor(kind: "notZip" | "damaged", detail = "") {
    super(`zip ${kind}${detail && `: ${detail}`}`);
    this.kind = kind;
  }
}

// A phone photo is a few MB; a crafted ZIP must not make us allocate gigabytes.
export const MAX_ENTRY_BYTES = 256 * 1024 * 1024;
const MAX_DIRECTORY_BYTES = 16 * 1024 * 1024;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function readExact(r: Reader, offset: number, length: number): Promise<Uint8Array> {
  if (offset < 0 || length < 0 || offset + length > r.size) throw new ZipError("damaged", "out of bounds");
  const b = await r.read(offset, length);
  if (b.length !== length) throw new ZipError("damaged", "short read");
  return b;
}

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** Two little-endian uint32 as one number; above 2^53 it would lose bits, so it counts as damaged. */
function u64(v: DataView, p: number): number {
  const n = v.getUint32(p + 4, true) * 2 ** 32 + v.getUint32(p, true);
  if (n > Number.MAX_SAFE_INTEGER) throw new ZipError("damaged", "zip64 value too big");
  return n;
}

export async function readIndex(r: Reader): Promise<ZipEntry[]> {
  const tailLen = Math.min(r.size, 22 + 0xffff);
  if (tailLen < 22) throw new ZipError("notZip");
  const tail = await readExact(r, r.size - tailLen, tailLen);
  const tv = view(tail);
  let at = -1;
  for (let i = tailLen - 22; i >= 0; i--) {
    // the comment length must run exactly to the end of the file, so a signature inside a comment is not taken
    if (tv.getUint32(i, true) === 0x06054b50 && i + 22 + tv.getUint16(i + 20, true) === tailLen) { at = i; break; }
  }
  if (at < 0) throw new ZipError("notZip");
  let count = tv.getUint16(at + 10, true);
  let cdSize = tv.getUint32(at + 12, true);
  let cdOffset = tv.getUint32(at + 16, true);
  // ZIP64 locator sits right before the end record; the tail buffer may not reach it, so read by absolute offset.
  const eocdPos = r.size - tailLen + at;
  const loc = eocdPos >= 20 ? view(await readExact(r, eocdPos - 20, 20)) : null;
  if (loc && loc.getUint32(0, true) === 0x07064b50) {
    const z = view(await readExact(r, u64(loc, 8), 56));
    if (z.getUint32(0, true) !== 0x06064b50) throw new ZipError("damaged", "zip64 end record");
    count = u64(z, 32);
    cdSize = u64(z, 40);
    cdOffset = u64(z, 48);
  } else if (cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new ZipError("damaged", "zip64 without locator");
  }
  if (cdSize > MAX_DIRECTORY_BYTES) throw new ZipError("damaged", "directory too big");
  const cd = await readExact(r, cdOffset, cdSize);
  const v = view(cd);
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) throw new ZipError("damaged", "central directory");
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    let csize = v.getUint32(p + 20, true);
    let size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const skip = nameLen + extraLen + v.getUint16(p + 32, true);
    let offset = v.getUint32(p + 42, true);
    if (p + 46 + skip > cd.length) throw new ZipError("damaged", "central directory");
    if (flags & 0x41 || (method !== 0 && method !== 8)) throw new ZipError("damaged", "unsupported entry");
    if (csize === 0xffffffff || size === 0xffffffff || offset === 0xffffffff) {
      // ZIP64 extra (id 1) holds only the sentinel fields, in the order size, csize, offset; stay inside this entry's extra.
      const x = p + 46 + nameLen;
      let q = x;
      while (q + 4 <= x + extraLen && v.getUint16(q, true) !== 1) q += 4 + v.getUint16(q + 2, true);
      const end = q + 4 + (q + 4 <= x + extraLen ? v.getUint16(q + 2, true) : 0);
      if (q + 4 > x + extraLen || end > x + extraLen) throw new ZipError("damaged", "zip64 extra");
      q += 4;
      const next = () => {
        if (q + 8 > end) throw new ZipError("damaged", "zip64 extra");
        q += 8;
        return u64(v, q - 8);
      };
      if (size === 0xffffffff) size = next();
      if (csize === 0xffffffff) csize = next();
      if (offset === 0xffffffff) offset = next();
    }
    const name = new TextDecoder().decode(cd.subarray(p + 46, p + 46 + nameLen));
    entries.push({ name, method, crc: v.getUint32(p + 16, true), csize, size, offset });
    p += 46 + skip;
  }
  return entries;
}

/** Seeks to the entry, uses the local header only to find the data, and checks length and CRC. */
export async function readEntry(r: Reader, e: ZipEntry): Promise<Uint8Array> {
  if (e.size > MAX_ENTRY_BYTES || e.csize > MAX_ENTRY_BYTES + (MAX_ENTRY_BYTES >> 10) + 1024) throw new ZipError("damaged", "entry too big");
  if (e.method === 0 && e.csize !== e.size) throw new ZipError("damaged", "size");
  const h = await readExact(r, e.offset, 30);
  const hv = view(h);
  if (hv.getUint32(0, true) !== 0x04034b50) throw new ZipError("damaged", "local header");
  // Streamed entries have 0 sizes in the local header: only the central directory is trusted.
  const data = await readExact(r, e.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true), e.csize);
  let out = data;
  if (e.method === 8) {
    try {
      out = inflateSync(data, { out: new Uint8Array(e.size) }); // silently truncates on mismatch: the checks below decide
    } catch {
      throw new ZipError("damaged", "inflate");
    }
  }
  if (out.length !== e.size || crc32(out) !== e.crc) throw new ZipError("damaged", `crc ${e.name}`);
  return out;
}
