// Photo viewer math. The functions are worklets (they run on the UI thread) and plain functions under node --test.
export const clamp = (v: number, lo: number, hi: number) => {
  "worklet";
  return Math.min(hi, Math.max(lo, v));
};

/** Size of a w x h picture shown whole ("contain") in the box. */
export const fit = (w: number, h: number, boxW: number, boxH: number) => {
  const k = Math.min(boxW / w, boxH / h);
  return { width: w * k, height: h * k };
};

/** Offset from the centre along one axis, held so a zoomed picture never leaves a gap it could cover. */
export const bound = (offset: number, scale: number, content: number, box: number) => {
  "worklet";
  const max = Math.max(0, (content * scale - box) / 2);
  return clamp(offset, -max, max);
};

/** Page after a swipe: a quarter of the width or a flick moves one page, never past the ends. */
export const pageAfter = (page: number, dx: number, vx: number, width: number, count: number) => {
  "worklet";
  const step = Math.abs(dx) > width / 4 || Math.abs(vx) > 500 ? (dx < 0 ? 1 : -1) : 0;
  return clamp(page + step, 0, count - 1);
};
