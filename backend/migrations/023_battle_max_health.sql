-- 023_battle_max_health.sql
-- D11 + B1 (owner decisions 2 and 3, council v4, 2026-11-26), server part.
--
-- 1. Each battle keeps both players' stored max_health from the moment of
--    the challenge. The session responses return it, so host and client
--    can use the same values (D11), and resolveBattle compares each final
--    health with that player's own value instead of the general 160
--    threshold (B1). NULL = a battle created before this migration; those
--    keep the 160 check.
-- 2. Old accounts are corrected to the GDD class base Health (the same table
--    as auth.service.js CLASS_BASE_STATS: Scout 80, Ranger 100, Titan 140).
--    Nothing else changes max_health, so any other value is a leftover from
--    before class stats (e.g. a Scout stored at 100). Current health is
--    capped at the corrected maximum.
--
-- Forward-only. Rolling back the columns means dropping them; the account
-- correction is not reversed.

BEGIN;

ALTER TABLE battles
    ADD COLUMN IF NOT EXISTS attacker_max_health INTEGER,
    ADD COLUMN IF NOT EXISTS defender_max_health INTEGER;

UPDATE players p
   SET max_health = c.base_health,
       health = LEAST(p.health, c.base_health),
       updated_at = now()
  FROM (VALUES ('Scout', 80), ('Ranger', 100), ('Titan', 140)) AS c (class_type, base_health)
 WHERE p.class_type = c.class_type
   AND p.max_health <> c.base_health;

COMMIT;
