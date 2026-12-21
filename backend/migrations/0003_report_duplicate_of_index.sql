-- Speeds up the admin portal's "times asked" count (duplicates pointing at a report).
CREATE INDEX report_duplicate_of ON report(duplicate_of);
