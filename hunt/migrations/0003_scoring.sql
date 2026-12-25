ALTER TABLE attempts ADD COLUMN score_tenths INTEGER
  CHECK (score_tenths IS NULL OR (typeof(score_tenths) = 'integer' AND score_tenths BETWEEN 0 AND 1000));

ALTER TABLE attempts ADD COLUMN jpeg_hash TEXT;

ALTER TABLE attempts ADD COLUMN original_hash TEXT;

CREATE INDEX attempt_jpeg_by_target ON attempts(target, jpeg_hash) WHERE jpeg_hash IS NOT NULL;

CREATE INDEX attempt_original_by_target ON attempts(target, original_hash) WHERE original_hash IS NOT NULL;

CREATE INDEX attempts_by_member_target ON attempts(member, target, sent);

-- Keep the old view available to the previous Worker during rollout.
-- SQLite returns bare columns from the row selected by the single MAX().
-- Fixed-width priority picks the highest score (NULL comes last), then the
-- earliest sequence. This keeps the ranking to one scan of correct attempts.
CREATE VIEW score_ranking AS
WITH best AS (
  SELECT member, score_tenths, seq,
    MAX(printf('%04d%019d', COALESCE(score_tenths + 1, 0), 9223372036854775807 - seq))
  FROM attempts WHERE verdict = 'right' GROUP BY member, target
), totals AS (
  SELECT member, COUNT(*) AS solved, SUM(score_tenths) AS total,
    MAX(CASE WHEN score_tenths IS NOT NULL THEN seq END) AS finished
  FROM best GROUP BY member
)
SELECT m.id, m.nickname, COALESCE(t.solved, 0) AS solved,
  COALESCE(t.total, 0) / 10.0 AS total, t.finished
FROM members m LEFT JOIN totals t ON m.id = t.member;
