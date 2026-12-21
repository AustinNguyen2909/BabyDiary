import { describe, expect, it } from "vitest";
import { ImageError, stripMetadata } from "../src/strip";
import { hasGps, jpeg, JPEG_CLEAN, PNG_CLEAN_LENGTH, png, bytesToText, webp } from "./images";

describe("stripMetadata", () => {
  it("jpeg: drops APP1/COM, keeps the rest", () => {
    const out = stripMetadata("image/jpeg", jpeg());
    expect([...out]).toEqual(JPEG_CLEAN);
  });
  it("png: drops text, exif and keeps IDAT/IEND", () => {
    const out = stripMetadata("image/png", png());
    expect(hasGps(out)).toBe(false);
    expect(out.length).toBe(PNG_CLEAN_LENGTH);
    expect(bytesToText(out)).toContain("IDAT");
  });
  it("webp: drops EXIF/XMP, clears VP8X flags, fixes the RIFF size", () => {
    const out = stripMetadata("image/webp", webp());
    expect(hasGps(out)).toBe(false);
    expect(out[20]).toBe(0x20); // VP8X flags: only ICC left
    expect(new DataView(out.buffer, out.byteOffset).getUint32(4, true)).toBe(out.length - 8);
    expect(bytesToText(out)).toContain("VP8 ");
  });
  it("jpeg: walks scans, strips APP1 between scans and drops data after EOI", () => {
    const app1 = [0xff, 0xe1, 0x00, 0x09, 0x47, 0x50, 0x53, 0x44, 0x41, 0x54, 0x41]; // "GPSDATA"
    const scan = [0xff, 0xda, 0x00, 0x02, 0x11, 0xff, 0x00, 0x22, 0xff, 0xff, 0xd0, 0x33]; // stuffed byte + fill byte + restart marker
    const input = Uint8Array.from([0xff, 0xd8, ...scan, ...app1, ...scan, 0xff, 0xd9, ...jpeg()]); // trailing second JPEG with EXIF
    const out = stripMetadata("image/jpeg", input);
    expect([...out]).toEqual([0xff, 0xd8, ...scan, ...scan, 0xff, 0xd9]);
    expect(hasGps(out)).toBe(false);
  });
  it("rejects wrong, truncated and malformed input", () => {
    expect(() => stripMetadata("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0x11]))).toThrow(ImageError); // no EOI
    expect(() => stripMetadata("image/webp", Uint8Array.from([0x52, 0x49, 0x46, 0x46, 16, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x45, 0x58, 0x49, 0x46, 4, 0, 0, 0, 1, 2, 3, 4]))).toThrow(ImageError); // EXIF only
    expect(() => stripMetadata("image/png", jpeg())).toThrow(ImageError);
    expect(() => stripMetadata("image/jpeg", jpeg().slice(0, 12))).toThrow(ImageError);
    expect(() => stripMetadata("image/png", png().slice(0, -5))).toThrow(ImageError);
    expect(() => stripMetadata("image/webp", webp().slice(0, -3))).toThrow(ImageError);
    expect(() => stripMetadata("image/jpeg", new Uint8Array([0xff, 0xd8]))).toThrow(ImageError);
  });
});
