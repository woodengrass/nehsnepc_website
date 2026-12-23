ALTER TABLE members ADD COLUMN solved INTEGER NOT NULL DEFAULT 0;

ALTER TABLE members ADD COLUMN finished INTEGER;

UPDATE members
SET (solved, finished) = (SELECT solved, finished FROM ranking WHERE ranking.id = members.id);

CREATE TABLE hunt_progress (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  reset INTEGER NOT NULL DEFAULT 0
);

INSERT INTO hunt_progress(id) VALUES (1);

CREATE TABLE attempt_changes (
  seq INTEGER PRIMARY KEY REFERENCES attempts(seq) ON DELETE CASCADE,
  revision INTEGER NOT NULL
);

CREATE INDEX changes_by_revision ON attempt_changes(revision);

CREATE INDEX attempts_by_target ON attempts(target);

CREATE INDEX correct_attempts_by_member_target ON attempts(member,target) WHERE verdict = 'right';

CREATE INDEX targets_by_photo ON targets(photo);

CREATE INDEX ranking_order ON members(solved DESC, finished, nickname, id, code);

CREATE INDEX attempts_by_member_order ON attempts(member, seq DESC);

CREATE TABLE member_hits (
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  target TEXT NOT NULL REFERENCES targets(id),
  first INTEGER NOT NULL,
  PRIMARY KEY (member, target)
);

CREATE INDEX hits_by_target ON member_hits(target, member);

INSERT INTO member_hits
SELECT member, target, MIN(seq) FROM attempts WHERE verdict = 'right' GROUP BY member, target;

DROP VIEW ranking;

CREATE VIEW ranking AS SELECT id, nickname, solved, finished FROM members;

CREATE TRIGGER change_after_attempt AFTER INSERT ON attempts BEGIN
  UPDATE hunt_progress SET revision = revision + 1;
  INSERT INTO attempt_changes VALUES (NEW.seq, (SELECT revision FROM hunt_progress));
END;

CREATE TRIGGER change_after_verdict AFTER UPDATE OF verdict, source ON attempts BEGIN
  UPDATE hunt_progress SET revision = revision + 1;
  INSERT OR REPLACE INTO attempt_changes VALUES (NEW.seq, (SELECT revision FROM hunt_progress));
END;

CREATE TRIGGER score_after_verdict AFTER UPDATE OF verdict ON attempts
WHEN (OLD.verdict = 'right') <> (NEW.verdict = 'right') BEGIN
  DELETE FROM member_hits WHERE member = NEW.member AND target = NEW.target;
  INSERT INTO member_hits
    SELECT NEW.member, NEW.target, seq FROM attempts
    WHERE member = NEW.member AND target = NEW.target AND verdict = 'right'
    ORDER BY seq LIMIT 1;
  UPDATE members SET (solved, finished) = (
    SELECT COUNT(*), MAX(first) FROM member_hits WHERE member = NEW.member
  ) WHERE id = NEW.member;
END;

CREATE TRIGGER remove_target_answers BEFORE DELETE ON targets BEGIN
  UPDATE members SET (solved, finished) = (
    SELECT COUNT(*), MAX(first) FROM member_hits WHERE member = members.id AND target <> OLD.id
  ) WHERE id IN (SELECT member FROM member_hits WHERE target = OLD.id);
  DELETE FROM member_hits WHERE target = OLD.id;
  DELETE FROM attempts WHERE target = OLD.id;
END;

CREATE TRIGGER change_after_target_added AFTER INSERT ON targets BEGIN
  UPDATE hunt_progress SET revision = revision + 1, reset = revision + 1;
END;

CREATE TRIGGER change_after_target_removed AFTER DELETE ON targets BEGIN
  UPDATE hunt_progress SET revision = revision + 1, reset = revision + 1;
END;

CREATE TRIGGER change_after_member_joined AFTER INSERT ON members BEGIN
  UPDATE hunt_progress SET revision = revision + 1;
END;

CREATE TRIGGER change_after_member_removed AFTER DELETE ON members BEGIN
  UPDATE hunt_progress SET revision = revision + 1, reset = revision + 1;
END;

-- The Worker saves the schedule with INSERT OR REPLACE.
CREATE TRIGGER change_after_event_saved AFTER INSERT ON event BEGIN
  UPDATE hunt_progress SET revision = revision + 1, reset = revision + 1;
END;
