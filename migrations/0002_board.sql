-- The day's high scores. Initials are three letters, set once, after a player finishes.
ALTER TABLE runs ADD COLUMN initials TEXT;
ALTER TABLE runs ADD COLUMN finished_at INTEGER;
-- Only signed runs are in this index, so playing a round still writes one row.
CREATE INDEX runs_board ON runs (day, score DESC, finished_at) WHERE initials IS NOT NULL;

-- One row per day, added to when a player finishes, so that nobody has to count all the runs.
-- counts is a flat JSON object. shared/board.ts says what its keys mean.
CREATE TABLE tallies (
  day TEXT PRIMARY KEY,
  counts TEXT NOT NULL
);
INSERT INTO tallies (day, counts)
SELECT day, json_group_object(key, n) FROM (
  SELECT day, key, SUM(v) AS n FROM (
    SELECT day, 'n' AS key, 1 AS v FROM runs WHERE finished = 1
    UNION ALL SELECT day, 't', score FROM runs WHERE finished = 1
    UNION ALL SELECT day, 'h' || score, 1 FROM runs WHERE finished = 1
    UNION ALL SELECT runs.day, 'p' || r.key, json_extract(r.value, '$.score') FROM runs, json_each(runs.rounds) AS r WHERE runs.finished = 1
    UNION ALL SELECT runs.day, r.key || json_extract(g.value, '$.code'), 1 FROM runs, json_each(runs.rounds) AS r, json_each(r.value, '$.guesses') AS g WHERE runs.finished = 1
  ) GROUP BY day, key
) GROUP BY day;
