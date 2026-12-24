-- Timestamps are ISO 8601 UTC text (e.g. 2026-12-21T10:00:00.000Z).
CREATE TABLE report (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  kind           TEXT NOT NULL CHECK (kind IN ('problem', 'feature')),
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  steps          TEXT,
  email          TEXT,
  device_json    TEXT,
  install_id     TEXT NOT NULL,
  app_version    TEXT,
  os             TEXT,
  lang           TEXT,
  status         TEXT NOT NULL DEFAULT 'new',
  priority       TEXT,
  duplicate_of   TEXT REFERENCES report(id),
  screenshot_key TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX report_install_id ON report(install_id);
CREATE INDEX report_status ON report(status, created_at);

CREATE TABLE report_note (
  id         TEXT PRIMARY KEY,
  report_id  TEXT NOT NULL REFERENCES report(id) ON DELETE CASCADE,
  direction  TEXT NOT NULL CHECK (direction IN ('internal', 'out', 'in')),
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX report_note_report ON report_note(report_id);

CREATE TABLE config (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
