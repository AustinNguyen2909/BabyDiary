// Review files in content/ <-> the app's own texts. Run from the repo root; how to use it: content/README.md
//   node scripts/review-content.mjs export   write the review files from the app
//   node scripts/review-content.mjs import   write reviewed texts back into the app (all or nothing)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const CONTENT = "mobile/src/content";
const LANGS = { vi: "Vietnamese", es: "Spanish", ja: "Japanese", ko: "Korean", "zh-Hans": "Simplified Chinese" };
const COUNTRIES = { US_CDC: "United States", UK_NHS: "United Kingdom", VN_MOH: "Vietnam", AU_NIP: "Australia" };
// English app texts that need an expert, not only a translator.
const HEALTH_KEYS = /^(health|food|growth|summary|reminder|vaccine|milestone)\.|^home\.(vaccines|recommendedFrom|due|phase|notice|support|focus)|^cal\.(vaccineDue|conception)|^common\.(leaps|countryWhy)|^day\.vaccinesDue|^settings\.reminders|^onb\.remind/;
const PRIVACY_KEYS = /^(consent|crash|lock)\.|^settings\.(stays|diagnostics|export|restoreHelper)|^feedback\.(device|email|screenshot)|^deleteBaby\.body|^restore\.warning|^update\.safe/;

const TS_LINE = /^ {2}("[^"]+"): ("(?:[^"\\]|\\.)*"),$/gm;
const read = (f) => readFileSync(f, "utf8");
const parse = (f) => {
  try {
    return JSON.parse(read(f));
  } catch (e) {
    throw new Error(`${f} is not valid JSON: ${e.message}`);
  }
};
const localeFile = (l) => `mobile/src/i18n/locales/${l}.ts`;
const localeTexts = (l) => Object.fromEntries([...read(localeFile(l)).matchAll(TS_LINE)].map((m) => [JSON.parse(m[1]), JSON.parse(m[2])]));

const row = (file, path, current, en, context) => ({ id: `${file}#${path.join("/")}`, file, path, current, en, context });
const appRows = (l, match) => {
  const en = localeTexts("en");
  return Object.entries(localeTexts(l)).filter(([k]) => match.test(k)).map(([k, v]) => row(localeFile(l), [k], v, l === "en" ? undefined : en[k]));
};
const permissionRows = (l) => {
  const en = parse("mobile/locales/en.json").ios;
  return Object.entries(parse(`mobile/locales/${l}.json`).ios).map(([k, v]) => row(`mobile/locales/${l}.json`, ["ios", k], v, l === "en" ? undefined : en[k], "iPhone permission question"));
};
function weekRows(l) {
  const file = l === "en" ? `${CONTENT}/weeks.json` : `${CONTENT}/i18n/${l}/weeks.json`;
  const english = parse(`${CONTENT}/weeks.json`);
  return parse(file).flatMap((w, i) => {
    const rows = [];
    const add = (path, what) => {
      const at = (o) => path.reduce((x, k) => x[k], o);
      rows.push(row(file, [i, ...path], at(w), l === "en" ? undefined : at(english[i]), `Weeks ${w.fromWeek} to ${w.toWeek}: ${what}`));
    };
    if (l === "en") add(["phase", "isLeapWindow"], "shown as a developmental leap window (true or false)");
    for (const k of ["title", "summary"]) add(["phase", k], `phase ${k}`);
    for (const k of ["notice", "support"]) w.phase[k].forEach((_, n) => add(["phase", k, n], k === "notice" ? "what you might notice" : "ways to support"));
    w.focusCards.forEach((c, n) => ["title", "preview", "detail"].forEach((k) => add(["focusCards", n, k], `${c.category} card, ${k}`)));
    return rows;
  });
}
const scheduleRows = (c) => {
  const file = `${CONTENT}/vaccines/${c}.json`;
  return parse(file).items.flatMap((v, i) => [
    row(file, ["items", i, "name"], v.name, undefined, "vaccine name"),
    row(file, ["items", i, "ageWeeks"], v.ageWeeks, undefined, `${v.name}: age when due, in weeks after birth`),
    row(file, ["items", i, "windowWeeks"], v.windowWeeks, undefined, `${v.name}: length of the recommended window, in weeks`),
  ]);
};
const vaccineNameRows = (l) => {
  const en = Object.fromEntries(Object.keys(COUNTRIES).flatMap((c) => parse(`${CONTENT}/vaccines/${c}.json`).items.map((v) => [v.id, v.name])));
  const file = `${CONTENT}/i18n/${l}/vaccines.json`;
  return Object.entries(parse(file)).map(([k, v]) => row(file, [k], v, en[k], "vaccine name"));
};

const reviewFiles = () => [
  { out: "content/pediatric/weekly-guidance.json", reviewer: "Pediatrician", rows: weekRows("en"), questions: ["Is every tip safe and correct for the age shown?", "Is it acceptable to show developmental leap windows, and are the weeks right?"] },
  ...Object.entries(COUNTRIES).map(([c, name]) => ({
    out: `content/clinical/vaccines-${c}.json`,
    reviewer: `Clinician who knows the vaccine schedule in ${name}`,
    source: parse(`${CONTENT}/vaccines/${c}.json`).source,
    rows: scheduleRows(c),
    questions: [
      "Does this match the current national schedule? Write missing or removed doses in `notes`.",
      ...(c === "UK_NHS" ? ["The 18-month doses added in January 2026 are missing. Which vaccines and ages should we add?", "Should MMR now be MMRV?"] : []),
    ],
  })),
  { out: "content/clinical/app-health-wording.json", reviewer: "Clinician", rows: appRows("en", HEALTH_KEYS), questions: ["Does any wording read as medical advice or a diagnosis? The app should only record what the parent enters."] },
  { out: "content/legal/app-privacy-wording.json", reviewer: "Lawyer", rows: [...appRows("en", PRIVACY_KEYS), ...permissionRows("en")], questions: ["Does the wording match `privacy_policy.md`, and is the consent question valid?"] },
  ...Object.entries(LANGS).flatMap(([l, name]) => [
    { out: `content/native-speaker/${l}/app.json`, reviewer: `Native ${name} speaker`, rows: [...appRows(l, /./), ...permissionRows(l)], questions: ["Is it correct, natural and warm for a new parent?"] },
    { out: `content/native-speaker/${l}/health.json`, reviewer: `Native ${name} speaker with a medical background`, rows: [...weekRows(l), ...vaccineNameRows(l)], questions: ["Is the health meaning the same as in English?", "Are these the vaccine names that parents know?"] },
  ]),
];

/** What a reviewer changed or wrote in one file. Rows are matched to the app's own list, so a file can't point anywhere else. */
function readReview({ out, rows }) {
  const doc = parse(out);
  const known = new Map(rows.map((r) => [r.id, r]));
  const got = new Map(doc.items.map((i) => [i.id, i]));
  const errors = [];
  for (const id of got.keys()) if (!known.has(id)) errors.push(`${out}: unknown id ${id}`);
  for (const id of known.keys()) if (!got.has(id)) errors.push(`${out}: missing id ${id}`);
  const edits = doc.items.filter((i) => known.has(i.id) && i.reviewed !== known.get(i.id).current && i.reviewed !== i.current).map((i) => ({ ...known.get(i.id), exported: i.current, reviewed: i.reviewed }));
  const comments = [...(doc.notes ? [`${out}: ${doc.notes}`] : []), ...doc.items.filter((i) => i.comment).map((i) => `${i.id}: ${i.comment}`)];
  const stale = doc.items.filter((i) => known.has(i.id) && i.en !== known.get(i.id).en).map((i) => i.id);
  return { doc, errors, edits, comments, stale };
}

function exportAll() {
  const files = reviewFiles();
  const old = new Map(files.filter((f) => existsSync(f.out)).map((f) => [f.out, readReview(f)]));
  const pending = [...old.values()].flatMap((r) => [...r.edits.map((e) => `edit not imported: ${e.id}`), ...r.comments.map((c) => `comment: ${c}`)]);
  if (pending.length) throw new Error(`Nothing exported, it would erase review work. Import the edits, and clear comments you have handled:\n${pending.join("\n")}`);
  for (const { out, reviewer, source, questions, rows } of files) {
    const doc = old.get(out)?.doc;
    // A sign-off only holds while the signed texts are still the app's texts.
    const signed = doc && doc.items.length === rows.length && doc.items.every((i, n) => i.id === rows[n].id && i.reviewed === rows[n].current && i.en === rows[n].en);
    const review = {
      reviewer,
      howTo: "Change only `reviewed`. Use `comment` or `notes` for questions. Keep words in {braces}, and never change `id` or `current`. Fill in `reviewedBy` and `reviewedOn` when done.",
      questions,
      source,
      reviewedBy: signed ? doc.reviewedBy : "",
      reviewedOn: signed ? doc.reviewedOn : "",
      notes: "",
      items: rows.map((r) => ({ id: r.id, context: r.context, en: r.en, current: r.current, reviewed: r.current, comment: "" })),
    };
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(review, null, 2) + "\n");
  }
  console.log(`Exported ${files.length} files.`);
}

const braces = (s) => JSON.stringify((String(s).match(/\{\w+\}/g) ?? []).sort());

function importAll() {
  const reviews = reviewFiles().map(readReview);
  const errors = reviews.flatMap((r) => r.errors);
  const byId = new Map();
  for (const e of reviews.flatMap((r) => r.edits)) {
    if (e.exported !== e.current) errors.push(`${e.id}: the app's text changed since the export, merge by hand`);
    else if (typeof e.reviewed !== typeof e.current || e.reviewed === "" || (typeof e.reviewed === "number" && !(Number.isInteger(e.reviewed) && e.reviewed >= 0))) errors.push(`${e.id}: wrong kind of value`);
    else if (braces(e.reviewed) !== braces(e.current)) errors.push(`${e.id}: the words in {braces} must stay`);
    else if (byId.has(e.id) && byId.get(e.id).reviewed !== e.reviewed) errors.push(`${e.id}: two review files disagree`);
    byId.set(e.id, e);
  }
  if (errors.length) throw new Error(`Nothing imported:\n${errors.join("\n")}`);

  for (const file of new Set([...byId.values()].map((e) => e.file))) {
    const edits = [...byId.values()].filter((e) => e.file === file);
    const text = read(file);
    if (file.endsWith(".ts")) {
      const next = new Map(edits.map((e) => [e.path[0], e.reviewed]));
      writeFileSync(file, text.replace(TS_LINE, (line, key) => (next.has(JSON.parse(key)) ? `  ${key}: ${JSON.stringify(next.get(JSON.parse(key)))},` : line)));
    } else {
      const data = JSON.parse(text);
      for (const e of edits) e.path.slice(0, -1).reduce((x, k) => x[k], data)[e.path.at(-1)] = e.reviewed;
      writeFileSync(file, JSON.stringify(data, null, 2) + (text.endsWith("\n") ? "\n" : ""));
    }
  }
  console.log(`Imported ${byId.size} changes.`);
  for (const e of byId.values()) console.log(`  ${e.id}`);
  const print = (title, list) => list.length && console.log(`\n${title}\n${list.map((x) => `  ${x}`).join("\n")}`);
  print("English changed, so check these in all five languages:", [...byId.values()].filter((e) => e.en === undefined && typeof e.reviewed === "string").map((e) => e.id));
  print("English changed after the export, so check these translations:", reviews.flatMap((r) => r.stale));
  print("Comments to handle by hand:", reviews.flatMap((r) => r.comments));
}

try {
  const run = { export: exportAll, import: importAll }[process.argv[2]];
  if (!run) throw new Error("Usage: node scripts/review-content.mjs export|import");
  run();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
