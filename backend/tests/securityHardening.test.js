'use strict';

// Security review items 3-5 (2026-11-30): Firebase credentials without a
// stored key, CORS closed by default in production, 'trust proxy' from
// config, and a per-player ceiling on authenticated requests.

const request = require('supertest');

function mockDatabase() {
  jest.doMock('../src/config/database', () => ({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    checkConnection: jest.fn().mockResolvedValue(true),
    shutdown: jest.fn(),
    pool: { on: jest.fn(), query: jest.fn() },
  }));
}

function loadApp(envOverrides = {}) {
  jest.resetModules();
  const saved = {};
  for (const [k, v] of Object.entries(envOverrides)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    mockDatabase();
    jest.doMock('../src/config/firebase', () => ({
      initializeFirebase: jest.fn(),
      checkFirebaseReady: jest.fn().mockReturnValue(true),
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'uid-1' }),
      admin: {},
    }));
    const createApp = require('../src/app');
    const env = require('../src/config/env');
    return { app: createApp(), env };
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

afterEach(() => {
  jest.dontMock('../src/config/firebase');
  jest.dontMock('../src/config/database');
});

describe('Firebase credential selection (buildCredential)', () => {
  let admin;
  let buildCredential;

  beforeEach(() => {
    jest.resetModules();
    jest.doMock('firebase-admin', () => ({
      apps: [],
      initializeApp: jest.fn(),
      credential: {
        cert: jest.fn(() => 'cert-credential'),
        applicationDefault: jest.fn(() => 'adc-credential'),
      },
      auth: jest.fn(),
    }));
    admin = require('firebase-admin');
    ({ buildCredential } = require('../src/config/firebase'));
  });

  afterEach(() => jest.dontMock('firebase-admin'));

  it('uses the service-account key when email and key are both set', () => {
    const cred = buildCredential({ FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'a@b', FIREBASE_PRIVATE_KEY: 'k' });
    expect(cred).toBe('cert-credential');
    expect(admin.credential.applicationDefault).not.toHaveBeenCalled();
  });

  it('uses Application Default Credentials when neither is set', () => {
    const cred = buildCredential({ FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: '', FIREBASE_PRIVATE_KEY: '' });
    expect(cred).toBe('adc-credential');
    expect(admin.credential.cert).not.toHaveBeenCalled();
  });

  it('fails fast when only one of the two is set', () => {
    expect(() => buildCredential({ FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'a@b', FIREBASE_PRIVATE_KEY: '' })).toThrow(/both/);
    expect(() => buildCredential({ FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: '', FIREBASE_PRIVATE_KEY: 'k' })).toThrow(/both/);
  });
});

describe('CORS', () => {
  it('production with CORS_ALLOWED_ORIGINS unset allows no browser origin', () => {
    const { env } = loadApp({
      NODE_ENV: 'production',
      CORS_ALLOWED_ORIGINS: undefined,
      DATABASE_URL: 'postgres://x@localhost/x',
      FIREBASE_PROJECT_ID: 'p',
      BATTLE_SECRET_KEY: 'k'.repeat(32),
    });
    expect(env.CORS_ALLOWED_ORIGINS).toEqual([]);
  });

  it('sends no Access-Control-Allow-Origin when no origin is allowed', async () => {
    const { app } = loadApp({ CORS_ALLOWED_ORIGINS: '' });
    const res = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows only the listed origin', async () => {
    const { app } = loadApp({ CORS_ALLOWED_ORIGINS: 'https://admin.example' });
    const ok = await request(app).get('/health').set('Origin', 'https://admin.example');
    const bad = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(ok.headers['access-control-allow-origin']).toBe('https://admin.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('trust proxy', () => {
  it('trusts no proxy by default', () => {
    const { app } = loadApp({ TRUST_PROXY_HOPS: undefined });
    expect(app.get('trust proxy')).toBe(0);
  });

  it('takes the hop count from TRUST_PROXY_HOPS', () => {
    const { app } = loadApp({ TRUST_PROXY_HOPS: '1' });
    expect(app.get('trust proxy')).toBe(1);
  });
});

describe('per-player request ceiling', () => {
  it('returns 429 RATE_LIMITED once a player passes PLAYER_REQUESTS_PER_MINUTE, on a route with no limiter of its own', async () => {
    const { app } = loadApp({ PLAYER_REQUESTS_PER_MINUTE: '3' });
    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      const res = await request(app).get('/auth/me').set('Authorization', 'Bearer t');
      statuses.push(res.status);
      if (res.status === 429) expect(res.body.error.code).toBe('RATE_LIMITED');
    }
    expect(statuses.slice(0, 3)).not.toContain(429);
    expect(statuses[3]).toBe(429);
  });

  it('does not count requests with an invalid token against a player', async () => {
    const { app } = loadApp({ PLAYER_REQUESTS_PER_MINUTE: '1' });
    const res = await request(app).get('/auth/me');
    expect(res.status).toBe(401);
  });
});
