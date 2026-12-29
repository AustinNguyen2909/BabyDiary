// Big-diary test data (R8): 3 babies over 5 years, 3,000 photos, in the app's own export format.
// node e2e/big-diary/make.mjs <out.zip> <photo.jpg>... <voice.m4a>   (photos are reused in turn, each under its own name)
import { closeSync, openSync, readFileSync, writeSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { todayISO } from "../../src/lib/age.ts";
import { addDays, addMonths } from "../../src/lib/date.ts";
import { writeZip } from "../../src/lib/export.ts";

const WORDS = "smiled laughed slept bath garden grandma milk nap walk rain song book stairs dog spoon blanket morning evening tooth crawl dance park blue ball sleepy happy little first again today".split(" ");
const TAGS = ["first_smile", "first_tooth", "first_steps", "first_word", null];
const uuid = (kind, n) => `${kind}0000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

/** Same data every run for the same day. The first baby has the most: 5 years, an entry a day, 1,800 photos. */
export function bigDiary(today = todayISO()) {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const note = () => Array.from({ length: 12 + rnd(40) }, () => WORDS[rnd(WORDS.length)]).join(" ");
  const d = { format: "babydiary-export", version: 2, exportedAt: new Date().toISOString(), babies: [], entries: [], photos: [], audio: [], vaccineRecords: [], healthLog: [], food: [], growth: [] };
  for (const [b, name, months, photos] of [[0, "Big Maya", 60, 1800], [1, "Big Leo", 36, 800], [2, "Big Kai", 13, 400]]) {
    const baby_id = `big-${b}`;
    const birth = addMonths(today, -months);
    d.babies.push({ id: baby_id, name, birth_date: birth, due_date: null, country: "US", show_leaps: 1 });
    const days = [];
    for (let day = birth; day <= today; day = addDays(day, 1)) days.push(day);
    days.forEach((date, i) => {
      const id = `${baby_id}-${i}`;
      const category = i % 30 === 5 ? "milestone" : i % 25 === 9 ? "health" : "diary";
      d.entries.push({ id, baby_id, date, category, note: i === 3 ? `zebra ${note()}` : note(), milestone_tag: category === "milestone" ? TAGS[rnd(TAGS.length)] : null, created_at: `${date}T10:00:00.000Z` });
      if (i % 12 === 0) d.audio.push({ id: uuid("b", d.audio.length), entry_id: id, file_name: `${uuid("b", d.audio.length)}.m4a`, duration_ms: 5000 });
      if (i % 9 === 0) d.healthLog.push({ id: `${id}-h`, baby_id, at: `${date}T09:30`, kind: "symptom", temp_c: null, text: "Cough", note: null });
      if (i % 30 === 0) d.growth.push({ id: `${id}-g`, baby_id, date, weight_g: 3500 + i * 8, length_mm: 500 + Math.floor(i / 3), head_mm: null, note: null });
      if (i % 15 === 0) d.food.push({ id: `${id}-f`, baby_id, name: `${WORDS[rnd(WORDS.length)]} ${i}`, first_date: date, reaction: 0, note: null });
    });
    for (let n = 0; n < photos; n++) {
      const day = Math.floor((n * days.length) / photos);
      const id = uuid("a", d.photos.length);
      d.photos.push({ id, entry_id: `${baby_id}-${day}`, file_name: `${id}.jpg`, position: n });
    }
  }
  return d;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, ...media] = process.argv.slice(2);
  const voice = readFileSync(media.pop());
  const jpgs = media.map((f) => readFileSync(f));
  const d = bigDiary();
  const files = [
    ...d.photos.map((p, i) => ({ path: `photos/${p.file_name}`, read: async () => jpgs[i % jpgs.length] })),
    ...d.audio.map((a) => ({ path: `audio/${a.file_name}`, read: async () => voice })),
  ];
  const fd = openSync(out, "w");
  await writeZip(d, files, async (c) => void writeSync(fd, c));
  closeSync(fd);
  console.log(`${d.babies.length} babies, ${d.entries.length} entries, ${d.photos.length} photos, ${d.audio.length} voice notes`);
}
