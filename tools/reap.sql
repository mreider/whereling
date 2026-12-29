-- Removes players who left long ago, with their games and any gifts still waiting for them. Safe to run at any time.
-- Runs after each release, and by hand from the "reap" workflow. The two rules:
--   1. Not used for a year.
--   2. Nothing in it (no wherebucks, no wherelings, no gift waiting) and not used for 30 days.
-- "Used" means played, bought, sent, or opened by code. used_at is in milliseconds.
DELETE FROM players
WHERE used_at < (unixepoch() - 365 * 86400) * 1000
   OR (used_at < (unixepoch() - 30 * 86400) * 1000 AND bucks = 0 AND owned = '[]'
       AND NOT EXISTS (SELECT 1 FROM gifts WHERE receiver_id = players.id));
