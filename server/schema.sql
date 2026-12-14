CREATE TABLE IF NOT EXISTS reports (
 id TEXT PRIMARY KEY NOT NULL,
 registered_at TEXT NOT NULL,
 metadata TEXT NOT NULL,
 pdf_sha256 TEXT NOT NULL,
 delete_sha256 TEXT NOT NULL,
 revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1))
);
CREATE INDEX IF NOT EXISTS reports_registered_at ON reports(registered_at);
