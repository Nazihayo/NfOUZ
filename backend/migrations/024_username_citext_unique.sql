-- 024_username_citext_unique.sql
-- Security (2026-11-30): username impersonation via case.
--
-- 002_players.sql makes username UNIQUE, but that constraint is
-- case-SENSITIVE, while auth.service.js dedup uses lower(username)
-- (player.repository.js getByUsername). So the "one player cannot register
-- a look-alike of another's username" rule rested only on the application
-- check, which has a check-then-insert race: two concurrent registrations
-- of 'Admin' and 'admin' both pass the app check and both pass the
-- case-sensitive UNIQUE ('Admin' <> 'admin'), producing two look-alike
-- names. A case-insensitive unique index closes it at the database level.
--
-- Fails if the table already holds case-duplicate usernames; that surfaces
-- an existing collision to resolve by hand (no silent data change). The
-- old case-sensitive constraint is kept — it is strictly weaker, so
-- dropping it is not required.

BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username_lower
    ON players (lower(username));

COMMIT;
