// Removes metadata (EXIF/GPS, XMP, IPTC, comments, text chunks) from an image; pixel data is copied unchanged.
export class ImageError extends Error {}
const bad = () => new ImageError("not a valid image");

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
};
const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const u32be = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset).getUint32(at);
const u32le = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset).getUint32(at, true);

function jpeg(b: Uint8Array): Uint8Array {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) throw bad();
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  for (;;) {
    if (i >= b.length || b[i] !== 0xff) throw bad();
    while (b[i + 1] === 0xff) i++; // fill bytes
    const m = b[i + 1];
    if (m === undefined || m === 0x00 || m === 0xd8) throw bad();
    // End of image: anything after it (e.g. a motion photo's second JPEG with its own EXIF) is dropped.
    if (m === 0xd9) return concat([...out, b.subarray(i, i + 2)]);
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      out.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > b.length) throw bad();
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (end > b.length || end < i + 4) throw bad();
    if (m !== 0xe1 && m !== 0xed && m !== 0xfe) out.push(b.subarray(i, end));
    i = end;
    if (m === 0xda) {
      // Entropy-coded data runs to the next marker other than a stuffed 0xFF00, a fill byte or a restart marker.
      let j = i;
      while (!(b[j] === 0xff && b[j + 1] !== 0x00 && b[j + 1] !== 0xff && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) {
        if (j + 1 >= b.length) throw bad();
        j++;
      }
      out.push(b.subarray(i, j));
      i = j;
    }
  }
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_DROP = ["eXIf", "tEXt", "zTXt", "iTXt", "tIME"];

function png(b: Uint8Array): Uint8Array {
  if (b.length < 8 || PNG_SIG.some((v, k) => b[k] !== v)) throw bad();
  const out: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const end = i + 12 + u32be(b, i);
    if (end > b.length) throw bad();
    const type = ascii(b, i + 4, 4);
    if (!PNG_DROP.includes(type)) out.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") return concat(out); // bytes after IEND are dropped
  }
  throw bad();
}

function webp(b: Uint8Array): Uint8Array {
  if (b.length < 20 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") throw bad();
  const end = 8 + u32le(b, 4);
  if (end > b.length || end < 20) throw bad();
  const out: Uint8Array[] = [];
  let i = 12;
  while (i < end) {
    if (i + 8 > end) throw bad();
    const size = u32le(b, i + 4);
    const next = i + 8 + size + (size & 1);
    if (next > end) throw bad();
    const type = ascii(b, i, 4);
    if (type === "VP8X") {
      if (size < 10) throw bad();
      const chunk = b.slice(i, next);
      chunk[8] &= ~0x0c; // EXIF (0x08) and XMP (0x04) flags
      out.push(chunk);
    } else if (type !== "EXIF" && type !== "XMP ") out.push(b.subarray(i, next));
    i = next;
  }
  if (!out.some((c) => ["VP8 ", "VP8L", "ANMF"].includes(ascii(c, 0, 4)))) throw bad(); // no image data left
  const body = concat(out);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, 4 + body.length, true);
  return concat([head, body]);
}

/** Throws ImageError when the bytes are not the declared format or are truncated. */
export function stripMetadata(type: ImageType, bytes: Uint8Array): Uint8Array {
  return { "image/jpeg": jpeg, "image/png": png, "image/webp": webp }[type](bytes);
}
