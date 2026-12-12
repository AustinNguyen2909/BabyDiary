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
