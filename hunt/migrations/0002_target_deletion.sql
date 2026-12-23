CREATE INDEX attempts_by_target ON attempts(target);

CREATE INDEX attempts_by_member_order ON attempts(member, seq DESC);

CREATE INDEX correct_attempts_by_member_target ON attempts(member, target) WHERE verdict = 'right';

CREATE INDEX targets_by_photo ON targets(photo);

CREATE TRIGGER remove_target_answers BEFORE DELETE ON targets BEGIN
  DELETE FROM attempts WHERE target = OLD.id;
END;
