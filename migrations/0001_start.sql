CREATE TABLE players (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

-- The set for a day is fixed the first time anyone asks for it.
CREATE TABLE days (
  day TEXT PRIMARY KEY,
  specimen_ids TEXT NOT NULL
);

-- One scored run per player per day. rounds is a JSON list, one entry per specimen.
CREATE TABLE runs (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  rounds TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  finished INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, day)
) WITHOUT ROWID;
