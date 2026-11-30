'use strict';

const { checkConnection } = require('../config/database');
const { checkFirebaseReady } = require('../config/firebase');
const env = require('../config/env');
const { success, error } = require('../utils/responseEnvelope');
const logger = require('../utils/logger');

/**
 * /health is unauthenticated and runs a real database round trip
 * (checkConnection -> SELECT 1). Without a brake, a flood of probes from an
 * external attacker turns straight into database-pool load and can starve
 * real traffic. The dependency snapshot is therefore cached for
 * HEALTH_CHECK_CACHE_SECONDS: within that window every probe returns the
 * last computed result and touches neither the database nor Firebase. A
 * per-IP rate limiter (health.routes.js) sits in front as defense in depth.
 *
 * TTL 0 (the test default) disables the cache so each test sees its own
 * mocked dependency state.
 */
let cachedSnapshot = null;

function snapshotIsFresh(now) {
  return (
    cachedSnapshot !== null &&
    env.HEALTH_CHECK_CACHE_SECONDS > 0 &&
    now - cachedSnapshot.computedAt < env.HEALTH_CHECK_CACHE_SECONDS * 1000
  );
}

async function computeSnapshot() {
  const [databaseOk, firebaseOk] = await Promise.all([
    checkConnection(),
    Promise.resolve(checkFirebaseReady()),
  ]);
  return { databaseOk, firebaseOk, computedAt: Date.now() };
}

/** Test seam: clears the cached snapshot so a fresh compute runs next call. */
function resetHealthCache() {
  cachedSnapshot = null;
}

/**
 * GET /health
 * Liveness/readiness probe used by uptime monitors, load balancers,
 * and the Alpha Release Checklist's "Backend Checklist" item.
 */
async function getHealth(req, res) {
  const now = Date.now();
  if (!snapshotIsFresh(now)) {
    cachedSnapshot = await computeSnapshot();
  }
  const { databaseOk, firebaseOk } = cachedSnapshot;

  const allOk = databaseOk && firebaseOk;

  const payload = {
    status: allOk ? 'ok' : 'degraded',
    uptime_seconds: Math.round(process.uptime()),
    checks: {
      database: databaseOk ? 'ok' : 'unreachable',
      firebase: firebaseOk ? 'ok' : 'not_initialized',
    },
    timestamp: new Date().toISOString(),
  };

  if (!allOk) {
    logger.warn('Health check reporting degraded status', { requestId: req.requestId, payload });
    return res.status(503).json(error('SERVICE_DEGRADED', 'One or more dependencies are unavailable.'));
  }

  return res.status(200).json(success(payload));
}

module.exports = { getHealth, resetHealthCache };
