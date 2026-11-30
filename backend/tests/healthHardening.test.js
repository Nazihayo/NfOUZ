'use strict';

// External-attacker hardening (2026-11-30): /health must not run a database
// round trip on every unauthenticated probe. The dependency snapshot is
// cached for HEALTH_CHECK_CACHE_SECONDS so a flood cannot exhaust the pool.

jest.mock('../src/config/database', () => ({
  checkConnection: jest.fn().mockResolvedValue(true),
  query: jest.fn(),
  shutdown: jest.fn(),
  pool: { on: jest.fn(), query: jest.fn() },
}));
jest.mock('../src/config/firebase', () => ({
  initializeFirebase: jest.fn(),
  checkFirebaseReady: jest.fn().mockReturnValue(true),
  verifyIdToken: jest.fn(),
  admin: {},
}));
jest.mock('../src/config/env', () => {
  const actual = jest.requireActual('../src/config/env');
  return { ...actual, HEALTH_CHECK_CACHE_SECONDS: 5 };
});

const request = require('supertest');
const { checkConnection } = require('../src/config/database');
const createApp = require('../src/app');
const { resetHealthCache } = require('../src/controllers/health.controller');

describe('/health caching (DoS brake)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetHealthCache();
  });

  it('hits the database only once across many rapid probes', async () => {
    const app = createApp();
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
    }
    expect(checkConnection).toHaveBeenCalledTimes(1);
  });

  it('recomputes after the cache is reset', async () => {
    const app = createApp();
    await request(app).get('/health');
    resetHealthCache();
    await request(app).get('/health');
    expect(checkConnection).toHaveBeenCalledTimes(2);
  });
});
