'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

/**
 * Ceiling on every authenticated request of one player, keyed on the
 * verified Firebase uid (never the IP: many players share one carrier IP).
 * Runs inside verifyFirebaseToken after the token is verified, so routes
 * without their own limiter (rateLimit.middleware.js) are covered too.
 * The limit is well above normal play (polling about every 4-5 s) and only
 * stops scripted floods. The store is in memory, so it is per instance.
 */
const playerRequestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.PLAYER_REQUESTS_PER_MINUTE,
  keyGenerator: (req) => req.firebaseUid,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again shortly.' },
  },
});

module.exports = { playerRequestLimiter };
