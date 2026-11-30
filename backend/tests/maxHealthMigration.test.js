'use strict';

// D11 (owner decision 2, 2026-11-26): migration 023 corrects stored
// max_health to the GDD class base Health. Its class table must stay equal
// to auth.service.js CLASS_BASE_STATS, which new accounts get.

const fs = require('fs');
const path = require('path');

const migration = fs.readFileSync(path.join(__dirname, '../migrations/023_battle_max_health.sql'), 'utf8');
const authService = fs.readFileSync(path.join(__dirname, '../src/services/auth.service.js'), 'utf8');

function migrationTable() {
  const values = migration.match(/FROM \(VALUES ([^)]*\)(?:, \([^)]*\))*)\)/);
  expect(values).not.toBeNull();
  return Object.fromEntries([...values[1].matchAll(/\('(\w+)', (\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
}

function authTable() {
  const block = authService.match(/const CLASS_BASE_STATS = \{([\s\S]*?)\};/);
  expect(block).not.toBeNull();
  return Object.fromEntries([...block[1].matchAll(/(\w+): \{ health: (\d+)/g)].map((m) => [m[1], Number(m[2])]));
}

describe('migration 023 (D11 account correction)', () => {
  it('uses the same class base Health as new accounts get', () => {
    expect(migrationTable()).toEqual(authTable());
    expect(authTable()).toEqual({ Scout: 80, Ranger: 100, Titan: 140 });
  });

  it('only touches accounts whose max_health differs, and caps current health', () => {
    expect(migration).toMatch(/AND p\.max_health <> c\.base_health/);
    expect(migration).toMatch(/health = LEAST\(p\.health, c\.base_health\)/);
  });

  it('adds both per-battle max health columns as nullable (older battles keep the 160 check)', () => {
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS attacker_max_health INTEGER,/);
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS defender_max_health INTEGER;/);
  });
});
