-- A player is a wallet. token_hash is the hash of the wallet code, which is not kept anywhere here:
-- a copy of this database opens nobody's wallet. Players from before this have a longer token until they next play.
ALTER TABLE players ADD COLUMN name TEXT;
-- The name without spaces or capitals, so that two names cannot look the same.
ALTER TABLE players ADD COLUMN name_key TEXT;
ALTER TABLE players ADD COLUMN bucks INTEGER NOT NULL DEFAULT 0;
-- A JSON list of ids from shared/wherelings.ts, so that buying one is a single write.
ALTER TABLE players ADD COLUMN owned TEXT NOT NULL DEFAULT '[]';
ALTER TABLE players ADD COLUMN avatar TEXT NOT NULL DEFAULT 'bear';
-- When the wallet was last used, in milliseconds, kept to about a day. tools/reap.sql removes wallets nobody uses.
ALTER TABLE players ADD COLUMN used_at INTEGER NOT NULL DEFAULT 0;
UPDATE players SET used_at = MAX(created_at, unixepoch() * 1000);
CREATE UNIQUE INDEX players_name ON players (name_key);
-- Everyone is paid for the days they have already finished.
UPDATE players SET bucks = (SELECT COALESCE(SUM(score), 0) FROM runs WHERE player_id = players.id AND finished = 1);

-- A whereling on its way to someone. The row goes when they take it.
CREATE TABLE gifts (
  id TEXT PRIMARY KEY,
  -- Empty when the sender's wallet is gone. The gift still arrives.
  sender_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  receiver_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX gifts_waiting ON gifts (receiver_id, created_at);
