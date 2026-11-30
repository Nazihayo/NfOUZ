'use strict';

require('dotenv').config();

/**
 * Centralized, validated environment configuration.
 * Every other module reads config through this file — never process.env directly.
 */

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === null || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function requiredMinLength(name, minLength) {
  const value = required(name);
  if (value.length < minLength) {
    throw new Error(`Environment variable ${name} must be at least ${minLength} characters.`);
  }
  return value;
}

function optional(name, fallback) {
  return process.env[name] ?? fallback;
}

function toBool(value, fallback) {
  if (value === undefined) return fallback;
  return String(value).toLowerCase() === 'true';
}

function toInt(value, fallback) {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const NODE_ENV = optional('NODE_ENV', 'development');
const IS_TEST = NODE_ENV === 'test';

const env = {
  NODE_ENV,
  IS_PRODUCTION: NODE_ENV === 'production',
  IS_TEST,
  PORT: toInt(process.env.PORT, 3000),
  LOG_LEVEL: optional('LOG_LEVEL', 'info'),

  // /health is unauthenticated and hits the database on each call. Caching
  // the dependency snapshot for a few seconds keeps a flood of probes from
  // exhausting the connection pool. 0 disables the cache (used under test so
  // each case sees its own mocked result).
  HEALTH_CHECK_CACHE_SECONDS: IS_TEST ? 0 : toInt(process.env.HEALTH_CHECK_CACHE_SECONDS, 5),
  // Per-IP ceiling on /health (defense in depth on top of the cache).
  HEALTH_REQUESTS_PER_MINUTE: toInt(process.env.HEALTH_REQUESTS_PER_MINUTE, 60),

  DATABASE_URL: IS_TEST
    ? optional('DATABASE_URL', 'postgres://nfouz:nfouz_pass@localhost:5432/nfouz_db_test')
    : required('DATABASE_URL'),
  DATABASE_SSL: toBool(process.env.DATABASE_SSL, false),
  // PEM of the CA that signed the database's server certificate, for
  // providers with a private CA (e.g. Cloud SQL server CA). Literal \n
  // sequences are converted, as for FIREBASE_PRIVATE_KEY. Unset means the
  // Node.js default trust store. The certificate is always verified.
  DATABASE_SSL_CA: optional('DATABASE_SSL_CA', '').replace(/\\n/g, '\n'),
  DATABASE_POOL_MAX: toInt(process.env.DATABASE_POOL_MAX, 10),

  // Firebase is optional under test so unit tests can run without real credentials.
  FIREBASE_PROJECT_ID: IS_TEST
    ? optional('FIREBASE_PROJECT_ID', 'nfouz-test')
    : required('FIREBASE_PROJECT_ID'),
  // Service-account key: set both, or neither. With neither, firebase.js
  // uses Application Default Credentials (on Cloud Run, the service's own
  // identity), so no private key has to be stored anywhere.
  FIREBASE_CLIENT_EMAIL: IS_TEST
    ? optional('FIREBASE_CLIENT_EMAIL', 'test@nfouz-test.iam.gserviceaccount.com')
    : optional('FIREBASE_CLIENT_EMAIL', ''),
  FIREBASE_PRIVATE_KEY: IS_TEST
    ? optional('FIREBASE_PRIVATE_KEY', '-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n')
    : optional('FIREBASE_PRIVATE_KEY', '').replace(/\\n/g, '\n'),

  // Browser origins only; the Unity app is not a browser and is not
  // affected. Production with the variable unset allows no origin.
  CORS_ALLOWED_ORIGINS: optional('CORS_ALLOWED_ORIGINS', NODE_ENV === 'production' ? '' : '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),

  // Number of reverse proxies in front of the app (Cloud Run: 1), for
  // Express 'trust proxy'. 0 = trust none, so X-Forwarded-For cannot be
  // spoofed when there is no proxy.
  TRUST_PROXY_HOPS: toInt(process.env.TRUST_PROXY_HOPS, 0),

  // Per-player ceiling on all authenticated requests, on top of the
  // per-route limiters (rateLimit.middleware.js). In-memory, so per instance.
  PLAYER_REQUESTS_PER_MINUTE: toInt(process.env.PLAYER_REQUESTS_PER_MINUTE, 300),

  // Sprint 4 — Nearby Players System: configurable radius/result limits
  // and the recency window used to decide "online" for nearby purposes
  // (no separate presence store is queried here — see location.service.js
  // for the reasoning).
  NEARBY_DEFAULT_RADIUS_METERS: toInt(process.env.NEARBY_DEFAULT_RADIUS_METERS, 1000),
  NEARBY_MAX_RADIUS_METERS: toInt(process.env.NEARBY_MAX_RADIUS_METERS, 1000),
  NEARBY_MAX_RESULTS: toInt(process.env.NEARBY_MAX_RESULTS, 50),
  NEARBY_ONLINE_THRESHOLD_SECONDS: toInt(process.env.NEARBY_ONLINE_THRESHOLD_SECONDS, 120),

  // Sprint 5 — Photon Multiplayer Foundation: battle challenge validation
  // and session grace-period timing. See Battle System v1.0 section 1 for
  // the 15x15m arena and Sprint 5 spec for the 15s disconnect grace period.
  BATTLE_MAX_CHALLENGE_DISTANCE_METERS: toInt(process.env.BATTLE_MAX_CHALLENGE_DISTANCE_METERS, 20),

  // Driving stop (utils/playerSafety.js): moving faster than this between
  // two location updates hides the player and blocks challenges for the
  // cooldown. The 300 km/h anti-spoofing limit in location.service.js is
  // separate.
  SAFETY_MAX_PLAY_SPEED_KMH: toInt(process.env.SAFETY_MAX_PLAY_SPEED_KMH, 25),
  SAFETY_FAST_MOVEMENT_MIN_DISTANCE_METERS: toInt(process.env.SAFETY_FAST_MOVEMENT_MIN_DISTANCE_METERS, 30),
  SAFETY_FAST_MOVEMENT_MAX_GAP_SECONDS: toInt(process.env.SAFETY_FAST_MOVEMENT_MAX_GAP_SECONDS, 60),
  SAFETY_FAST_MOVEMENT_COOLDOWN_SECONDS: toInt(process.env.SAFETY_FAST_MOVEMENT_COOLDOWN_SECONDS, 120),
  BATTLE_DISCONNECT_GRACE_SECONDS: toInt(process.env.BATTLE_DISCONNECT_GRACE_SECONDS, 15),
  BATTLE_READY_TIMEOUT_SECONDS: toInt(process.env.BATTLE_READY_TIMEOUT_SECONDS, 30),
  BATTLE_SESSION_MAX_DURATION_SECONDS: toInt(process.env.BATTLE_SESSION_MAX_DURATION_SECONDS, 90),
  // Pre-match countdown once both players are ready — must stay equal to
  // Unity's Constants.Battle.CountdownSeconds (Battle System v1.0 section 2).
  BATTLE_COUNTDOWN_SECONDS: toInt(process.env.BATTLE_COUNTDOWN_SECONDS, 3),

  // Sprint 6 — Full Combat System: battle resolution. Values are NOT new
  // design — they are the already-approved GDD v1.0 section 7 (Influence
  // System: +15 win / -10 loss) and section 8 (Control System: 120 minute
  // Controlled duration) numbers, which the backend is only now
  // implementing for the first time. Must stay equal to Unity's
  // Constants.Influence.WinDelta/LossDelta and Constants.Control.ControlDurationMinutes.
  INFLUENCE_WIN_DELTA: toInt(process.env.INFLUENCE_WIN_DELTA, 15),
  INFLUENCE_LOSS_DELTA: toInt(process.env.INFLUENCE_LOSS_DELTA, -10),
  CONTROL_DURATION_MINUTES: toInt(process.env.CONTROL_DURATION_MINUTES, 120),

  // Sprint 6 final security correction — signed authoritative battle
  // result. Host Mode Alpha limitation: "host" means whichever player
  // client holds the Photon Fusion room's host role, not a separate
  // server process — see battle.service.js resolveBattle's doc comment.
  // These are anti-cheat/anomaly bounds, not new gameplay design values.
  COMBAT_RULES_VERSION: optional('COMBAT_RULES_VERSION', '6.1.0'),
  // Server key the per-battle host signing secret is derived from
  // (battleResultSignature.deriveSecret), so the secret is not stored in the
  // database. Required in production (every instance needs the same one, at
  // least 32 characters). Elsewhere a random key per process is used when
  // unset: battles still open across a restart then cannot be resolved.
  BATTLE_SECRET_KEY: NODE_ENV === 'production'
    ? requiredMinLength('BATTLE_SECRET_KEY', 32)
    : optional('BATTLE_SECRET_KEY', '') || require('crypto').randomBytes(32).toString('hex'),
  RESULT_MAX_AGE_SECONDS: toInt(process.env.RESULT_MAX_AGE_SECONDS, 120),
  RESULT_MAX_CLOCK_SKEW_SECONDS: toInt(process.env.RESULT_MAX_CLOCK_SKEW_SECONDS, 15),
  RESULT_MAX_DURATION_SECONDS: toInt(process.env.RESULT_MAX_DURATION_SECONDS, 130), // 90s Battle + 30s Overtime + buffer
  RESULT_MAX_PLAUSIBLE_HEALTH: toInt(process.env.RESULT_MAX_PLAUSIBLE_HEALTH, 500), // coarse anomaly bound — highest approved MaxHealth is Titan's 140

  // Sprint 6 final gameplay-completion pass — Alpha security mode
  // (explicit "provisional" tier). A result that passes every hard check
  // above (signature, participants, nonce, not a duplicate, not expired,
  // not contradictory) but trips one of these SOFTER plausibility
  // heuristics is still accepted and recorded (so it can't be replayed),
  // but is marked 'pending_review' rather than 'resolved' — Influence and
  // Control are withheld until a human reviews it. These are heuristics,
  // not proof of cheating: a real match can legitimately (if rarely) end
  // very quickly or run close to the timeout, so the thresholds are
  // intentionally looser than RESULT_MAX_DURATION_SECONDS/
  // RESULT_MAX_PLAUSIBLE_HEALTH above, which remain hard, non-negotiable
  // rejections for values that are outright impossible.
  RESULT_SUSPICIOUS_MIN_DURATION_SECONDS: toInt(process.env.RESULT_SUSPICIOUS_MIN_DURATION_SECONDS, 2), // faster than this to a decisive kill is implausible
  RESULT_SUSPICIOUS_DURATION_SECONDS: toInt(process.env.RESULT_SUSPICIOUS_DURATION_SECONDS, 125), // within 5s of the 130s hard cap
  RESULT_SUSPICIOUS_HEALTH_THRESHOLD: toInt(process.env.RESULT_SUSPICIOUS_HEALTH_THRESHOLD, 160), // above every approved class's MaxHealth (Titan's 140 is highest) but still under the 500 hard cap

  // Sprint 8 — Friends system.
  FRIEND_LIMIT: toInt(process.env.FRIEND_LIMIT, 100),
  FRIEND_REQUEST_EXPIRY_DAYS: toInt(process.env.FRIEND_REQUEST_EXPIRY_DAYS, 7),

  // Sprint 8 — SOS system.
  SOS_MAX_NOTIFIED_FRIENDS: toInt(process.env.SOS_MAX_NOTIFIED_FRIENDS, 10),
  SOS_FRIENDSHIP_MIN_AGE_HOURS: toInt(process.env.SOS_FRIENDSHIP_MIN_AGE_HOURS, 24),
  // Reuses the same "online" recency proxy as the Nearby Players System
  // (NEARBY_ONLINE_THRESHOLD_SECONDS) rather than a second presence store.

  // Sprint 8 — Rescue system (remote virtual rescue: reservation -> guard
  // battle -> success/failure; no physical navigation, no Mapbox route).
  RESCUE_RESERVATION_TIMEOUT_SECONDS: toInt(process.env.RESCUE_RESERVATION_TIMEOUT_SECONDS, 30),
  RESCUE_GUARD_BATTLE_DURATION_SECONDS: toInt(process.env.RESCUE_GUARD_BATTLE_DURATION_SECONDS, 60),
  RESCUE_MIN_CONTROL_REMAINING_SECONDS: toInt(process.env.RESCUE_MIN_CONTROL_REMAINING_SECONDS, 90),
  RESCUE_PROTECTION_MINUTES: toInt(process.env.RESCUE_PROTECTION_MINUTES, 30),
  RESCUE_REWARD_CREDITS: toInt(process.env.RESCUE_REWARD_CREDITS, 50),
  RESCUE_REWARD_XP: toInt(process.env.RESCUE_REWARD_XP, 80),
  RESCUE_MAX_REWARDED_PER_DAY: toInt(process.env.RESCUE_MAX_REWARDED_PER_DAY, 3),
  RESCUE_SAME_TARGET_COOLDOWN_HOURS: toInt(process.env.RESCUE_SAME_TARGET_COOLDOWN_HOURS, 24),
  // Sprint 8 correction (final pass) — "Failed attempt cooldown is 10
  // minutes": after a rescue attempt on a given SOS fails, no new
  // acceptMission for that SAME sos_id is allowed until this many minutes
  // have passed since that failure's resolved_at.
  RESCUE_FAILED_ATTEMPT_COOLDOWN_MINUTES: toInt(process.env.RESCUE_FAILED_ATTEMPT_COOLDOWN_MINUTES, 10),

  // Sprint 8 Critical Security Patch — "Guard battle success must be
  // validated authoritatively": the server, not the client, now decides
  // whether a guard battle is won. Reimplementing RescueGuardCombat.cs's
  // real-time combat (timing windows, dodge inputs) server-side would be a
  // full redesign of an already-built system, which this patch is
  // explicitly scoped NOT to do. Instead, the authoritative outcome is
  // decided by the SERVER at guard-battle START time (before the client
  // can possibly know it) via a fair weighted coin flip, stored, and never
  // overridden by whatever the client later reports — see
  // rescue.service.js#startGuardBattle/resolveGuardBattle. This constant
  // is the base win probability for that roll.
  RESCUE_GUARD_BATTLE_SUCCESS_PROBABILITY: parseFloat(process.env.RESCUE_GUARD_BATTLE_SUCCESS_PROBABILITY || '0.65'),

  // Sprint 8 correction (final pass) — SOS may re-announce to friends in up
  // to 3 notification rounds, at least this many minutes apart. A duplicate
  // createSos call is what triggers the next round (see sos.service.js).
  SOS_MAX_NOTIFICATION_ROUNDS: toInt(process.env.SOS_MAX_NOTIFICATION_ROUNDS, 3),
  SOS_NOTIFICATION_ROUND_MIN_INTERVAL_MINUTES: toInt(process.env.SOS_NOTIFICATION_ROUND_MIN_INTERVAL_MINUTES, 15),

  // Sprint 8 — Rescue Guard combat stats (approved GDD values).
  RESCUE_GUARD_HEALTH: toInt(process.env.RESCUE_GUARD_HEALTH, 160),
  RESCUE_GUARD_MOVE_SPEED_MPS: parseFloat(process.env.RESCUE_GUARD_MOVE_SPEED_MPS || '4.6'),
  RESCUE_GUARD_BASIC_DAMAGE: toInt(process.env.RESCUE_GUARD_BASIC_DAMAGE, 15),
  RESCUE_GUARD_BASIC_RANGE_METERS: parseFloat(process.env.RESCUE_GUARD_BASIC_RANGE_METERS || '2'),
  RESCUE_GUARD_BASIC_WINDUP_SECONDS: parseFloat(process.env.RESCUE_GUARD_BASIC_WINDUP_SECONDS || '0.35'),
  RESCUE_GUARD_BASIC_CYCLE_SECONDS: parseFloat(process.env.RESCUE_GUARD_BASIC_CYCLE_SECONDS || '1.2'),
  RESCUE_GUARD_SPECIAL_INTERVAL_SECONDS: toInt(process.env.RESCUE_GUARD_SPECIAL_INTERVAL_SECONDS, 8),
  RESCUE_GUARD_SPECIAL_DAMAGE: toInt(process.env.RESCUE_GUARD_SPECIAL_DAMAGE, 24),
  RESCUE_GUARD_SPECIAL_RANGE_METERS: parseFloat(process.env.RESCUE_GUARD_SPECIAL_RANGE_METERS || '3'),
  RESCUE_GUARD_SPECIAL_WINDUP_SECONDS: parseFloat(process.env.RESCUE_GUARD_SPECIAL_WINDUP_SECONDS || '0.9'),
};

module.exports = env;
