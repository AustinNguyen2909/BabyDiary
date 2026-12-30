// node --test scripts/review-content.test.mjs (from the repo root). Works on a temporary copy of the texts.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const script = resolve("scripts/review-content.mjs");
const VI = "content/native-speaker/vi/app.json";
const UK = "content/clinical/vaccines-UK_NHS.json";

function setup() {
  const cwd = mkdtempSync(join(tmpdir(), "review-"));
  for (const d of ["mobile/src/content", "mobile/src/i18n/locales", "mobile/locales"]) cpSync(d, join(cwd, d), { recursive: true });
  const run = (cmd) => {
    const r = spawnSync("node", [script, cmd], { cwd, encoding: "utf8" });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const read = (f) => readFileSync(join(cwd, f), "utf8");
  const edit = (f, change) => {
    const d = JSON.parse(read(f));
    change(d, (id) => d.items.find((i) => i.id.endsWith(id)));
    writeFileSync(join(cwd, f), JSON.stringify(d));
  };
  assert.equal(run("export").code, 0);
  return { cwd, run, read, edit };
}

test("no edits: import changes nothing", () => {
  const { run, read } = setup();
  assert.match(run("import").out, /Imported 0 changes/);
  for (const f of ["mobile/src/i18n/locales/vi.ts", "mobile/src/content/weeks.json", "mobile/locales/ja.json"]) assert.equal(read(f), readFileSync(f, "utf8"));
});

test("edits reach the app, comments are shown, sign-off survives the next export", () => {
  const { run, read, edit } = setup();
  edit(VI, (d, at) => { at("#common.save").reviewed = 'Lưu "ngay" $& nhé'; d.reviewedBy = "Lan"; });
  edit(UK, (d, at) => { at("#items/0/ageWeeks").reviewed = 9; d.notes = "add 18 months"; });
  const r = run("import");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Imported 2 changes[\s\S]*add 18 months/);
  assert.ok(read("mobile/src/i18n/locales/vi.ts").includes('  "common.save": "Lưu \\"ngay\\" $& nhé",'));
  assert.equal(JSON.parse(read("mobile/src/content/vaccines/UK_NHS.json")).items[0].ageWeeks, 9);
  assert.equal(run("export").code, 1); // the note is not handled yet
  edit(UK, (d) => { d.notes = ""; });
  assert.equal(run("export").code, 0);
  assert.equal(JSON.parse(read(VI)).reviewedBy, "Lan");
});

test("bad edits import nothing", () => {
  const bad = [
    [VI, (d, at) => { at("#babyMenu.edit").reviewed = "Sửa"; }, /braces/],
    [VI, (d) => { d.items[0].id = "package.json#name"; }, /unknown id/],
    [UK, (d, at) => { at("#items/0/ageWeeks").reviewed = "8"; }, /wrong kind/],
    [VI, (d, at) => { Object.assign(at("#common.save"), { current: "old", reviewed: "new" }); }, /changed since the export/],
  ];
  const { run, read, edit } = setup();
  const before = read("mobile/src/i18n/locales/vi.ts");
  for (const [file, change, message] of bad) {
    const good = read(file);
    edit(VI, (d, at) => { at("#common.back").reviewed = "Về"; });
    edit(file, change);
    const r = run("import");
    assert.equal(r.code, 1);
    assert.match(r.out, message);
    assert.equal(read("mobile/src/i18n/locales/vi.ts"), before);
    edit(VI, (d, at) => { at("#common.back").reviewed = at("#common.back").current; });
    edit(file, (d) => Object.assign(d, JSON.parse(good)));
  }
});
