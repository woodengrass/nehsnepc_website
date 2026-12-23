CREATE TABLE IF NOT EXISTS event (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  start INTEGER NOT NULL,
  end INTEGER NOT NULL CHECK (end > start)
);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
  code TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  member TEXT REFERENCES members(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS logins (
  bucket TEXT PRIMARY KEY,
  minute INTEGER NOT NULL,
  tries INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS targets (
  id TEXT PRIMARY KEY,
  area TEXT NOT NULL,
  photo TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  target TEXT NOT NULL REFERENCES targets(id),
  request TEXT NOT NULL,
  photo TEXT UNIQUE NOT NULL,
  sent INTEGER NOT NULL,
  verdict TEXT NOT NULL DEFAULT 'review' CHECK (verdict IN ('right','angle','wrong','review')),
  source TEXT NOT NULL DEFAULT 'judging' CHECK (source IN ('judging','judge','officer')),
  UNIQUE (member, request)
);
CREATE INDEX IF NOT EXISTS latest ON attempts(member, sent);

-- A late review credits the original submission. Repeat hits never move that finish line.
CREATE VIEW IF NOT EXISTS ranking AS
WITH hits AS (
  SELECT member, target, MIN(seq) AS first_hit
  FROM attempts WHERE verdict = 'right' GROUP BY member, target
)
SELECT m.id, nickname, COUNT(first_hit) AS solved, MAX(first_hit) AS finished
FROM members m LEFT JOIN hits ON m.id = hits.member GROUP BY m.id;
