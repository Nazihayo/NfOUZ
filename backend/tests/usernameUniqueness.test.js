'use strict';

// Security (2026-11-30): username uniqueness must be case-insensitive at
// the database level, not only in the application dedup, so two concurrent
// registrations of 'Admin' and 'admin' cannot both succeed.

const fs = require('fs');
const path = require('path');

const migration = fs.readFileSync(path.join(__dirname, '../migrations/024_username_citext_unique.sql'), 'utf8');
const repo = fs.readFileSync(path.join(__dirname, '../src/repositories/player.repository.js'), 'utf8');

describe('username uniqueness is case-insensitive', () => {
  it('migration 024 adds a UNIQUE index on lower(username)', () => {
    expect(migration).toMatch(/CREATE UNIQUE INDEX[\s\S]*ON players \(lower\(username\)\)/i);
  });

  it('the dedup read matches on lower(username), so the index and the check agree', () => {
    expect(repo).toMatch(/lower\(username\) = lower\(\$1\)/i);
  });
});
