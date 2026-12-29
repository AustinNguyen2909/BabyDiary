export interface MigrationDb {
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string): Promise<T | null>;
}

// Append-only: index = version - 1. Never edit a shipped entry.
export const MIGRATIONS: string[] = [
  `
CREATE TABLE baby (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  due_date TEXT,
  country TEXT NOT NULL,
  show_leaps INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE entry (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  note TEXT,
  milestone_tag TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX entry_date ON entry(date);
CREATE TABLE photo (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE TABLE audio (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL UNIQUE REFERENCES entry(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  duration_ms INTEGER NOT NULL
);
CREATE TABLE vaccine_record (
  schedule_item_id TEXT PRIMARY KEY,
  done_date TEXT NOT NULL,
  entry_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
  note TEXT
);
`,
  `
-- baby first: nothing references it yet, so a rebuild is safe, and entry.baby_id needs the new text id.
CREATE TABLE baby_new (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  due_date TEXT,
  country TEXT NOT NULL,
  show_leaps INTEGER NOT NULL DEFAULT 1
);
INSERT INTO baby_new (id, name, birth_date, due_date, country, show_leaps)
  SELECT lower(hex(randomblob(16))), name, birth_date, due_date, country, show_leaps FROM baby;
DROP TABLE baby;
ALTER TABLE baby_new RENAME TO baby;
-- ADD COLUMN, never rebuild entry: dropping it would cascade-delete photo and audio.
ALTER TABLE entry ADD COLUMN baby_id TEXT REFERENCES baby(id) ON DELETE CASCADE;
UPDATE entry SET baby_id = (SELECT id FROM baby);
DROP INDEX entry_date;
CREATE INDEX entry_baby_date ON entry(baby_id, date);
CREATE TABLE vaccine_record_new (
  baby_id TEXT NOT NULL REFERENCES baby(id) ON DELETE CASCADE,
  schedule_item_id TEXT NOT NULL,
  done_date TEXT NOT NULL,
  entry_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
  note TEXT,
  PRIMARY KEY (baby_id, schedule_item_id)
);
INSERT INTO vaccine_record_new (baby_id, schedule_item_id, done_date, entry_id, note)
  SELECT (SELECT id FROM baby), schedule_item_id, done_date, entry_id, note FROM vaccine_record;
DROP TABLE vaccine_record;
ALTER TABLE vaccine_record_new RENAME TO vaccine_record;
`,
  `
CREATE TABLE health_log (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL REFERENCES baby(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  temp_c REAL,
  text TEXT,
  note TEXT
);
CREATE INDEX health_log_baby_at ON health_log(baby_id, at);
`,
  `
CREATE TABLE food (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL REFERENCES baby(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  first_date TEXT NOT NULL,
  reaction INTEGER NOT NULL DEFAULT 0,
  note TEXT
);
CREATE INDEX food_baby_date ON food(baby_id, first_date);
`,
  `
CREATE TABLE growth (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL REFERENCES baby(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  weight_g INTEGER,
  length_mm INTEGER,
  head_mm INTEGER,
  note TEXT,
  CHECK (weight_g IS NOT NULL OR length_mm IS NOT NULL OR head_mm IS NOT NULL)
);
CREATE INDEX growth_baby_date ON growth(baby_id, date);
`,
  // Feedback outbox: not diary data (never exported, never touched by restore or delete-baby).
  `
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payload TEXT NOT NULL,
  screenshot_path TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  report_id TEXT,
  code TEXT,
  posted_at INTEGER,
  created_at INTEGER NOT NULL
);
`,
  // Without it every photo lookup reads the whole table: the calendar took seconds with 3,000 photos.
  `
CREATE INDEX photo_entry ON photo(entry_id, position);
`,
];

export async function migrateDb(db: MigrationDb): Promise<void> {
  await db.execAsync("PRAGMA journal_mode = WAL");
  await db.execAsync("PRAGMA foreign_keys = ON");
  const row = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  for (let v = row?.user_version ?? 0; v < MIGRATIONS.length; v++) {
    try {
      await db.execAsync(
        `BEGIN;\n${MIGRATIONS[v]}\n;PRAGMA user_version = ${v + 1};\nCOMMIT;`,
      );
    } catch (e) {
      await db.execAsync("ROLLBACK").catch(() => {});
      throw e;
    }
  }
}
