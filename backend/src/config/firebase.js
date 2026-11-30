'use strict';

const admin = require('firebase-admin');
const env = require('./env');
const logger = require('../utils/logger');

let initialized = false;

/**
 * Service-account key when FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY
 * are both set (laptop); otherwise Application Default Credentials (Cloud
 * Run's service identity, or GOOGLE_APPLICATION_CREDENTIALS). Exactly one
 * of the two set is a configuration mistake and fails fast.
 */
function buildCredential(config = env) {
  const hasEmail = Boolean(config.FIREBASE_CLIENT_EMAIL);
  const hasKey = Boolean(config.FIREBASE_PRIVATE_KEY);
  if (hasEmail !== hasKey) {
    throw new Error('Set both FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY, or neither (Application Default Credentials).');
  }
  if (hasEmail) {
    return admin.credential.cert({
      projectId: config.FIREBASE_PROJECT_ID,
      clientEmail: config.FIREBASE_CLIENT_EMAIL,
      privateKey: config.FIREBASE_PRIVATE_KEY,
    });
  }
  return admin.credential.applicationDefault();
}

/**
 * Initializes the Firebase Admin SDK exactly once per process.
 * Safe to call multiple times — subsequent calls are no-ops.
 */
function initializeFirebase() {
  if (initialized) {
    return admin;
  }

  if (admin.apps.length > 0) {
    initialized = true;
    return admin;
  }

  try {
    admin.initializeApp({
      credential: buildCredential(),
      projectId: env.FIREBASE_PROJECT_ID,
    });
    initialized = true;
    logger.info('Firebase Admin SDK initialized', { projectId: env.FIREBASE_PROJECT_ID });
  } catch (err) {
    logger.error('Firebase Admin SDK initialization failed', { error: err.message });
    throw err;
  }

  return admin;
}

/**
 * Verifies the Firebase Admin SDK is initialized and can reach the project.
 * Used by the health endpoint. Does not make a network call by default —
 * a lightweight check is sufficient for a liveness probe.
 * @returns {boolean}
 */
function checkFirebaseReady() {
  return initialized && admin.apps.length > 0;
}

/**
 * Verifies a Firebase ID token. Throws if invalid or expired.
 * Used by auth middleware in later sprints.
 * @param {string} idToken
 */
async function verifyIdToken(idToken) {
  initializeFirebase();
  return admin.auth().verifyIdToken(idToken);
}

module.exports = { admin, initializeFirebase, checkFirebaseReady, verifyIdToken, buildCredential };
