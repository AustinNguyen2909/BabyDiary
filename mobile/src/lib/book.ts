import { formatAge } from "./age.ts";
import { MILESTONES } from "./compose.ts";
import { monitoring } from "./events.ts";
import type { Entry } from "./db.ts";
import type { Lang } from "../i18n/index.ts";
import type { Translate } from "./reminders.ts";

const MAX_PHOTOS = 4;
const MAX_NOTES = 3;
const NOTE_CHARS = 280;
const MAX_EDGE = 1000;

// ---- date math ('YYYY-MM-DD', UTC so DST never shifts a day) ----
const p2 = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${String(d.getUTCFullYear()).padStart(4, "0")}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
const parts = (s: string) => s.split("-").map(Number) as [number, number, number];

/** birth + n months; a day missing from the target month (31st, Feb 29) lands on that month's last day. */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const idx = y * 12 + (m - 1) + n;
  const ty = Math.floor(idx / 12);
  const tm = idx % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(ty, tm, Math.min(d, last))));
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return iso(new Date(Date.UTC(y, m - 1, d + n)));
}

/** Number of life years that have started on `today` (year N starts at birth + (N-1) years). 0 before birth. */
export function yearCount(birth: string, today: string): number {
  let n = 0;
  while (addMonths(birth, 12 * n) <= today) n++;
  return n;
}

/** Month k (0-based since birth) spans [birth + k months, birth + k+1 months - 1 day], clipped to the year and today. */
export function yearMonths(birth: string, year: number, today: string): { k: number; from: string; to: string }[] {
  const yearEnd = addDays(addMonths(birth, 12 * year), -1);
  const out: { k: number; from: string; to: string }[] = [];
  for (let k = 12 * (year - 1); k < 12 * year; k++) {
    const from = addMonths(birth, k);
    if (from > today) break;
    const to = [addDays(addMonths(birth, k + 1), -1), yearEnd, today].sort()[0];
    out.push({ k, from, to });
  }
  return out;
}

// ---- grouping ----
export type BookMonth = {
  k: number;
  from: string;
  to: string;
  milestones: { tag: string | null; note: string | null }[];
  photos: string[]; // file names from bookMonths, data URIs once embedded
  notes: string[];
  voice: number;
};
export type BookModel = { name: string; birth: string; year: number; months: BookMonth[] };

export const trimNote = (s: string) => {
  const c = Array.from(s.trim());
  return c.length > NOTE_CHARS ? c.slice(0, NOTE_CHARS).join("").trimEnd() + "…" : c.join("");
};

/** Months of the year that have entries (empty months are dropped). Entries need not be sorted. */
export function bookMonths(birth: string, year: number, today: string, entries: Entry[]): BookMonth[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at));
  const out: BookMonth[] = [];
  for (const m of yearMonths(birth, year, today)) {
    const es = sorted.filter((e) => e.date >= m.from && e.date <= m.to);
    if (!es.length) continue;
    out.push({
      ...m,
      milestones: es.filter((e) => e.category === "milestone" && (e.milestone_tag || e.note?.trim())).map((e) => ({ tag: e.milestone_tag, note: e.note?.trim() || null })),
      photos: es.flatMap((e) => e.photos).slice(0, MAX_PHOTOS),
      notes: es.filter((e) => e.category !== "milestone" && e.note?.trim()).slice(0, MAX_NOTES).map((e) => trimNote(e.note!)),
      voice: es.filter((e) => e.audio).length,
    });
  }
  return out;
}

type Db = { getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]> };

/** Entries in [from, to] with photos and audio: three queries total. */
export async function bookEntries(db: Db, babyId: string, from: string, to: string): Promise<Entry[]> {
  const rows = await db.getAllAsync<Omit<Entry, "photos" | "audio">>("SELECT * FROM entry WHERE baby_id = ? AND date BETWEEN ? AND ? ORDER BY date, created_at", babyId, from, to);
  const photos = await db.getAllAsync<{ entry_id: string; file_name: string }>(
    "SELECT p.entry_id, p.file_name FROM photo p JOIN entry e ON e.id = p.entry_id WHERE e.baby_id = ? AND e.date BETWEEN ? AND ? ORDER BY p.position",
    babyId, from, to,
  );
  const audio = await db.getAllAsync<{ entry_id: string; file_name: string; duration_ms: number }>(
    "SELECT a.entry_id, a.file_name, a.duration_ms FROM audio a JOIN entry e ON e.id = a.entry_id WHERE e.baby_id = ? AND e.date BETWEEN ? AND ?",
    babyId, from, to,
  );
  return rows.map((r) => {
    const a = audio.find((x) => x.entry_id === r.id);
    return { ...r, photos: photos.filter((p) => p.entry_id === r.id).map((p) => p.file_name), audio: a ? { file_name: a.file_name, duration_ms: a.duration_ms } : null };
  });
}

/** True when the year (clipped to today) has at least one entry. */
export async function yearHasEntries(db: Db, babyId: string, birth: string, year: number, today: string): Promise<boolean> {
  const to = addDays(addMonths(birth, 12 * year), -1);
  const r = await db.getAllAsync<{ x: number }>("SELECT 1 AS x FROM entry WHERE baby_id = ? AND date BETWEEN ? AND ? LIMIT 1", babyId, addMonths(birth, 12 * (year - 1)), to < today ? to : today);
  return r.length > 0;
}

// ---- HTML ----
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Print document, not app UI: Scrapbook palette (docs/design_directions.md §2) lives here.
const PAPER = "#F7F1E6";
const TERRACOTTA = "#C97B63";
const OLIVE = "#8FA382";
const INK = "#4A3F35";

const CSS = `
@page { margin: 0; }
* { box-sizing: border-box; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; background: ${PAPER}; color: ${INK}; font-family: Georgia, "Times New Roman", serif; font-size: 14px; line-height: 1.5; }
.page { -webkit-print-color-adjust: exact; print-color-adjust: exact; min-height: 100vh; padding: 48px 40px; page-break-after: always; background: ${PAPER}; }
.page:last-child { page-break-after: auto; }
h1, h2 { font-weight: normal; margin: 0 0 8px; color: ${TERRACOTTA}; }
h1 { font-size: 44px; line-height: 1.15; }
h2 { font-size: 28px; }
.meta { color: ${OLIVE}; font-size: 16px; margin: 0 0 16px; }
.cover { text-align: center; padding-top: 80px; }
.cover h1 { font-size: 64px; line-height: 1.1; margin-bottom: 20px; }
.cover .meta { font-size: 22px; }
.rule { border: 0; border-top: 2px dashed ${OLIVE}; margin: 16px 0 24px; }
.photos { display: flex; flex-wrap: wrap; gap: 18px; margin: 20px 0; justify-content: center; }
.polaroid { break-inside: avoid; page-break-inside: avoid; background: #fff; padding: 8px 8px 24px; box-shadow: 0 2px 6px rgba(74,63,53,.3); transform: rotate(-2deg); }
.polaroid:nth-child(even) { transform: rotate(2deg); }
.polaroid img { display: block; width: 240px; max-width: 100%; height: auto; }
.cover .polaroid img { width: 420px; }
.cover .polaroid { display: inline-block; margin-top: 32px; }
h3 { font-size: 16px; font-weight: normal; color: ${OLIVE}; margin: 20px 0 6px; }
ul { margin: 0; padding-left: 20px; }
li { margin-bottom: 4px; }
li b { color: ${TERRACOTTA}; font-weight: normal; }
.note { margin: 0 0 10px; padding-left: 12px; border-left: 3px solid ${OLIVE}; white-space: pre-wrap; overflow-wrap: anywhere; }
.voice { margin-top: 16px; color: ${OLIVE}; font-style: italic; }
`;

/** One HTML document: cover + one page per month in `model.months` (already filtered; photos are data URIs). */
export function bookHtml(model: BookModel, tr: Translate, lang: Lang, fmt: (iso: string) => string): string {
  const cover = model.months.flatMap((m) => m.photos)[0];
  const tagName = (tag: string) => {
    const m = MILESTONES.find((x) => x.tag === tag);
    return m ? tr(m.key) : tag;
  };
  const polaroids = (ps: string[]) => (ps.length ? `<div class="photos">${ps.map((s) => `<div class="polaroid"><img src="${s}"></div>`).join("")}</div>` : "");
  const page = (m: BookMonth) => `<section class="page">
<h2>${esc(m.k === 0 ? tr("book.firstMonth") : formatAge({ kind: "months", months: m.k, weeks: 0 }, lang))}</h2>
<p class="meta">${esc(fmt(m.from))} – ${esc(fmt(m.to))}</p><hr class="rule">
${m.milestones.length ? `<h3>${esc(tr("cat.milestone"))}</h3><ul>${m.milestones.map((x) => `<li>${x.tag ? `<b>${esc(tagName(x.tag))}</b>` : ""}${x.tag && x.note ? " – " : ""}${x.note ? esc(x.note) : ""}</li>`).join("")}</ul>` : ""}
${polaroids(m.photos)}
${m.notes.map((n) => `<p class="note">${esc(n)}</p>`).join("")}
${m.voice ? `<p class="voice">${esc(tr("book.voice", { count: m.voice }))}</p>` : ""}
</section>`;
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${CSS}</style></head><body>
<section class="page cover"><h1>${esc(model.name)}</h1>
<p class="meta">${esc(tr("book.born", { date: fmt(model.birth) }))}</p>
<p class="meta">${esc(tr("book.year", { n: model.year }))}</p>${cover ? `<div class="polaroid"><img src="${cover}"></div>` : ""}</section>
${model.months.map(page).join("\n")}
</body></html>`;
}

// ---- Expo part (dynamic imports keep the pure part runnable under node --test) ----
async function embedPhoto(fileName: string): Promise<string | null> {
  const { File } = await import("expo-file-system");
  const { photosDir } = await import("./photos.ts");
  const IM = await import("expo-image-manipulator");
  const f = new File(photosDir(), fileName);
  let ctx: ReturnType<typeof IM.ImageManipulator.manipulate> | undefined;
  let ref: Awaited<ReturnType<NonNullable<typeof ctx>["renderAsync"]>> | undefined;
  try {
    if (!f.exists) return null;
    ctx = IM.ImageManipulator.manipulate(f.uri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE });
    ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ format: IM.SaveFormat.JPEG, compress: 0.7, base64: true });
    try { new File(out.uri).delete(); } catch {} // temp JPEG in cache
    return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
  } catch {
    return null; // unreadable photo: skip it
  } finally {
    ref?.release();
    ctx?.release();
  }
}

/** Builds the PDF for life year `year` and opens the share sheet. Returns "unavailable" when sharing is missing, "empty" when the year has no entries. */
export async function createBook(db: Db, baby: { id: string; name: string; birth_date: string }, year: number, onProgress: (done: number, total: number) => void): Promise<"ok" | "empty" | "unavailable"> {
  const Sharing = await import("expo-sharing");
  const Print = await import("expo-print");
  const { t, lang, fmtDate } = await import("../i18n/device.ts");
  const { todayISO } = await import("./age.ts");
  if (!(await Sharing.isAvailableAsync())) return "unavailable";

  const today = todayISO();
  const first = addMonths(baby.birth_date, 12 * (year - 1));
  const last = addDays(addMonths(baby.birth_date, 12 * year), -1);
  const months = bookMonths(baby.birth_date, year, today, await bookEntries(db, baby.id, first, last < today ? last : today));
  if (!months.length) return "empty";

  const m = await monitoring();
  const { uri } = await m.traced("book_render", async () => {
    onProgress(0, months.length);
    for (let i = 0; i < months.length; i++) {
      const uris: string[] = [];
      for (const name of months[i].photos) {
        const u = await embedPhoto(name); // sequential on purpose: one decoded image at a time
        if (u) uris.push(u);
      }
      months[i] = { ...months[i], photos: uris };
      onProgress(i + 1, months.length);
    }
    const html = bookHtml({ name: baby.name, birth: baby.birth_date, year, months }, t, lang, (d) => fmtDate(d, { day: "numeric", month: "short", year: "numeric" }));
    return Print.printToFileAsync({ html });
  });
  try {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: t("book.dialog") });
  } catch {
    // dismissing the share sheet is not an error
  }
  return "ok";
}
