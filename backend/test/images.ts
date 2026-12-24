// Tiny hand-built images for tests. EXIF payloads contain the marker text "GPSDATA".
const enc = (s: string) => [...s].map((c) => c.charCodeAt(0));
export const bytesToText = (b: Uint8Array) => String.fromCharCode(...b);
export const hasGps = (b: Uint8Array) => bytesToText(b).includes("GPSDATA");

export const jpeg = (): Uint8Array =>
  Uint8Array.from([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x01, 0x02, // APP0 kept
    0xff, 0xe1, 0x00, 0x0f, ...enc("Exif"), 0, 0, ...enc("GPSDATA"), // APP1 dropped
    0xff, 0xfe, 0x00, 0x04, 0x41, 0x42, // COM dropped
    0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9, // scan kept
  ]);
export const JPEG_CLEAN = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x01, 0x02, 0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9];

const be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le = (n: number) => be(n).reverse();
const pngChunk = (type: string, data: number[]) => [...be(data.length), ...enc(type), ...data, 0, 0, 0, 0];
export const png = (): Uint8Array =>
  Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...pngChunk("IHDR", new Array(13).fill(1)),
    ...pngChunk("eXIf", enc("GPSDATA")),
    ...pngChunk("tEXt", enc("k\0GPSDATA")),
    ...pngChunk("IDAT", [9, 8, 7]),
    ...pngChunk("IEND", []),
  ]);
export const PNG_CLEAN_LENGTH = 8 + 25 + 15 + 12;

const riff = (chunks: number[]) => Uint8Array.from([...enc("RIFF"), ...le(4 + chunks.length), ...enc("WEBP"), ...chunks]);
const wchunk = (type: string, data: number[]) => [...enc(type), ...le(data.length), ...data, ...(data.length & 1 ? [0] : [])];
export const webp = (): Uint8Array =>
  riff([
    ...wchunk("VP8X", [0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), // flags: ICC 0x20, EXIF 0x08, XMP 0x04
    ...wchunk("EXIF", enc("GPSDATA")),
    ...wchunk("XMP ", enc("GPSDATA")),
    ...wchunk("VP8 ", [1, 2, 3, 4]),
  ]);
