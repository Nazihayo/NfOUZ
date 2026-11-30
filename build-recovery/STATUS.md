# NFOUZ: current status

Read this first. `HANDOFF.md` keeps the full history; this file only says
where things stand now. Update it in the same commit as any change it
describes.

Last updated: 2026-11-05 22:15, branch `claude/sprint-5-photon-multiplayer-5jv8v2`.

## Overall: PARTIAL

Players see each other on both devices (D1 fixed). The second two-device battle
(2026-11-05) ran without `FieldAccessException` (D8) and both devices reached
the Battle state, but it was not a real fight: nothing moved and no damage
happened on either device (D12), and the result came from a health mismatch (D11).

Statuses (see `CLAUDE.md` → Verification): VERIFIED, PARTIAL, FAILED, BLOCKED.

## Verification, by gate

| Check | Status | Evidence (commit, date) |
|---|---|---|
| Backend `npm test` (includes Unity asset checks) | VERIFIED | 35 suites / 493 tests, laptop, 2026-11-04 |
| CI (`.github/workflows/backend-tests.yml`) | see GitHub Actions | added 2026-11-03; a green run there is the evidence |
| Backend `npm run test:contract:db` | BLOCKED | needs a database; last run item 22 |
| Unity C# compiles | VERIFIED for `e77d87a` | laptop, batchmode, 2026-11-04: 0 errors in the log (Android target, Photon, Firebase and Mapbox defines on) |
| EditMode | VERIFIED for `e77d87a` | 386/386 (347 Nfouz + 39 Mapbox), 0 failed, laptop, batchmode, 2026-11-04 09:30 (XML kept locally, not committed) |
| PlayMode | VERIFIED for `6742d52` | 9/9, 0 failed, laptop, batchmode, 2026-11-04 09:36 (XML kept locally, not committed) |
| Android APK with Photon | VERIFIED | `nfouz-photon.apk` built and installed, 2026-11-02 (owner's screenshots) |
| Login → MainMap on phone and Editor | VERIFIED | 2026-11-02 (owner's screenshots); new account gets class stats (Scout 80/120) |
| `PHOTON_FUSION_AVAILABLE` committed in ProjectSettings | PARTIAL | edited as text in the cloud (one line, same as the laptop's local diff); counts once Unity has opened and re-saved it |
| Players visible to each other | VERIFIED for `b5f35d3` | 2026-11-03 21:58: phone (`nfouz-markers.apk`) and Editor Simulator each show two markers, own and the other player's (owner's photo) |
| Challenge → battle → result between two devices | FAILED for Editor `7627607` + phone APK `996be28` | 2026-11-05: challenge to `resolve` and the return to MainMap ran, with no `FieldAccessException`; nothing moved and no damage happened (D12), and the devices disagreed at time end (D11). See "Second two-device battle" |

## Open defects

| ID | Defect | Status of root cause |
|---|---|---|
| D1 | No player markers visible on either map (owner's screenshots, 2026-11-02) | **Root cause confirmed 2026-11-03:** the markers were person-sized (about 2 units) while the MainMap camera is about 700 units away, so they drew under one pixel. Scene view showed the marker standing on the ground, at its map position, tiny next to the buildings (owner's screenshot); the terrain hypothesis is ruled out. Fix `c8dcec1`: both marker roots scaled x20 in Unity (the tap collider scales with them). Regression test `backend/tests/unity/mapMarkers.test.js` fails on the old prefabs. Verified 2026-11-03: both devices see both markers |
| D2 | No complete two-device battle yet | First attempt 2026-11-04 failed on D8; second attempt 2026-11-05 failed on D12 (E3, E4) and D11 (E5). Step-by-step retest and evidence E1–E7: `FIRST_BATTLE_CHECKLIST.md` |
| D11 | At time end the host and the client compute different results; a player can win with no recorded damage | **Mechanism shown by code and data, runtime values not logged:** `BattleManager.InitializeCombatant` takes the local player's real max health from `PlayerSession`, but the opponent's from the class base table. `aya3` is a Scout with stored 100/100 (base is 80), `miran` a Scout with 80/80. Host (phone): `miran` 80/80 = 100%, `aya3` 100/80 = 125%, so `aya3` wins. Client (Editor): `aya3` 100/100 = 100%, `miran` 80/80 = 100%, so Overtime. Both match the logs. Reproduction: this battle. Not fixed. **Owner decision 2026-11-26 (council v4, decision 2):** the server supplies both players' stored max health and `BattleManager` uses it instead of the class table; old accounts are corrected to the GDD class values. Fixed together with B1. **Server part committed 2026-11-30, tests only (see "D11 + B1 server part" below); Unity part not written, so D11 is not fixed on the devices yet** |
| B1 | A client (not only the host) can claim any health above 0 and any known class in `RPC_SetProfile`, and the host uses the claimed class for the opponent's max health; the server flags only health of 160 or more for anyone | **Found by reading the code (council v4 report 03, director spot-check), not reproduced with a modified client:** `NetworkPlayerController.cs` `RPC_SetProfile` rejects only health of 0 or less; `BattleManager.cs` sets the opponent's max health from the declared class; `env.js` holds the single 160 threshold. Separate from D9 (host trust). **Owner decision 2026-11-26 (decision 3):** the host rejects health above the server-supplied max, and the server checks each final health against that player's stored value. **Server check committed 2026-11-30 (pending_review above the stored value); the host-side rejection in `RPC_SetProfile` is Unity work, not written yet** |
| D12 | In the battle nothing moved on either device and no damage happened (owner's report, 2026-11-05) | **Root cause not established; no log records input or spawns.** On the host, 3 attack attempts were rejected: `Basic attack ... 12,00m > 2,2m` and Pulse Arc out of range twice, so at least one device's button input reached the host, and the avatars were still 12 m apart 73 s into the match. The log does not say which device sent them. Not yet checked: both avatars present, input authority, `MoveX`/`MoveZ` values. Next step: observe them in the Editor Inspector during a battle |
| D8 | Editor client stuck on "connecting" in Battle; `FieldAccessException` for `Fusion.NetworkBehaviour:InvokeRpc` and `:Ptr` (`NetworkPlayerController.Spawned`, line 235, then every tick) | **Cause supported by evidence, fix not tried:** both fields are `internal` in `Fusion.Runtime.dll`, and `Nfouz.Runtime` is not in its `InternalsVisibleTo` list. Weaved `Fusion.Unity.dll` (`allowUnsafeCode: true`) carries `UnverifiableCode` and `SkipVerification`; weaved `Nfouz.Runtime.dll` (`allowUnsafeCode: false`) has neither. `Assets/_Project/Scripts/Nfouz.Runtime.asmdef` is the only weaved assembly here with it off. The Player setting is on, but an asmdef has its own flag. Ruled out: all Fusion assemblies and references are 2.0.13; `Nfouz.Runtime` is in `AssembliesToWeave`. Phone (IL2CPP) logged 0 of these errors. **Fix applied (owner approved 2026-11-04):** `allowUnsafeCode: true` in that asmdef, no Library deletion. After it, weaved `Nfouz.Runtime.dll` carries `UnverifiableCode` and `SkipVerification`; batchmode EditMode 386/386, PlayMode 9/9, backend 493/493. These tests did not show the error before the fix either. **Fix verified 2026-11-05 in a two-client battle (Editor `7627607`):** 0 `FieldAccessException` in `Editor.log` after joining the room (about 34,000 in the first battle), and the Editor went through Countdown into Battle. Regression guard in `backend/tests/unity/networking.test.js` |
| D9 | A battle gets a result while one player is frozen | **Confirmed in code and data, design decision open:** `resolveBattle` accepts the host's signed result and needs nothing from the other player. Host Mode Alpha documents this as a limitation. Not changed. Owner decision 2026-11-04: accepted for Alpha (Host Mode limit); fixed by dedicated servers in Beta; no prize competitions before. |
| D10 | Phone showed `CurlError 52: Empty reply from server` (owner's report) | **Not reproduced, cause unknown.** 0 matches in the recorded phone Unity log (10:09:47 to 11:17:30), `Editor.log` and the server log. Server stayed up and `adb reverse` was on. The phone was then disconnected, so the full `adb logcat` could not run. Hypothesis to test: Node's default 5 s `keepAliveTimeout` racing the client's roughly 5 s polling |
| D3 | Markers used Unity's default material (pink under URP) | Confirmed. **Fix committed:** five URP Lit materials in `Assets/_Project/Art/Materials` (own blue, opponent red, selection amber, controlled orange, protected teal), assigned in both marker prefabs. Unity re-saved both prefabs and all five materials in batchmode on the laptop, 2026-11-04: every marker renderer resolves to its material and shader, no content change. Not yet checked on a device. Test `mapMarkers.test.js` fails on the old prefabs |
| D4 | The stats panel covers the top of the map | Seen on both devices in the owner's screenshots; cause not traced |
| D6 | `[ServiceLocator] Accessed before initialization` when Play starts in a scene other than Boot | Expected: start Play from Boot. Not a defect in the build (Boot is scene 0) |
| D7 | Challenge button disabled, no challenge sent (owner's photo, 2026-11-03 22:10) | **Root cause confirmed 2026-11-04:** the opponent marker's DistanceText read 37 m, over `MaxChallengeDistanceMeters` (20 m), so the button was disabled as designed; the Editor dev location was 37 m from the phone's indoor GPS fix. Backend log: no `POST /battle/challenge`. **UI fix (owner approved 2026-11-04), compiled and EditMode-tested on e77d87a, not yet tried on a device:** while the button is disabled the panel shows the reason in place of the class, e.g. `بعيد: 38 م (التحدي حتى 20 م)`. EditMode test added |
| D5 | No sign-out button; changing accounts needed Android "Clear data" | **Owner approved 2026-11-04 ("fix everything"). Code committed, compiled on e77d87a; no test covers the sign-out path; not yet tried:** `SettingsScreen` sign-out flow (confirm popup, push token deactivation best effort, Firebase sign-out, API token cleared, SOS local state cleared, session cleared, Login). `SignOutButton` added to MainMap's Settings panel in batchmode on 2026-11-04 and assigned to `SettingsScreen.signOutButton` and `pushNotificationHandler`; its look and tap are not checked yet. Not verified: push re-registration after a sign-in in the same app run |

## First two-device battle (2026-11-04, `996be28`)

Battle `ca309753-453f-41aa-8275-30b4e91b58cf`. Phone: `miran`, attacker and
Photon host. Editor: `aya3`, defender and client.

- **Worked:** `POST /battle/challenge` 10:10:11 UTC, `accept` 10:10:23, `ready`
  twice 10:10:28 and 10:10:29, both clients in the Photon room. The Editor's first
  join got `GameNotFound` and its retry as Client succeeded. The D7 distance
  message showed in the Editor (`بعيد: 43 م`).
- **Failed:** the Editor threw `FieldAccessException` from the first `Spawned()`
  (D8) and logged it about 34,000 times. `BattleManager` warned 1,594 times that
  it found no `PlayerCombat`.
- **Result:** `POST /battle/.../resolve` at 10:12:05.807 UTC. The server log does
  not record the caller. It was the phone: only the host holds the signing
  secret, `host_player_id` is `miran`, and the phone logged `CompleteMatch` then.
  A normal signed result, not a forfeit: `status` `resolved`, `forfeited_by` and
  both `*_disconnected_at` null, `duration_seconds` 90, winner `miran`. The final
  health values are not stored, so why the attacker won is not established.
- **Accepted after `session_expires_at`** (10:11:42), about 23 s later:
  `resolveBattle` does not check that column, and stale battles expire on a
  separate no-result cutoff.
- **Real effects on these test accounts:** `miran` influence +15 (now 115),
  `aya3` influence -10 (now 90), and `aya3` controlled by `miran` until 12:12:05
  UTC (`control_relationships`). Not reverted; a frozen client caused them. At
  20:52 UTC `is_controlled` still read true; `battle.service.js` has a
  self-heal step for stale rows, not yet seen running here.

## Second two-device battle (2026-11-05, Editor `7627607`, phone APK `996be28`)

Battle `dfce2b61-662a-4645-ac5e-a587cc0ffc03`. Phone: `miran`, attacker and
Photon host. Editor: `aya3`, defender and client. Requests: `challenge` 21:05:03
UTC, `accept` 21:05:10, `ready` 21:05:14 and 21:05:17, `resolve` 21:06:50.

| # | Evidence | Status | Detail |
|---|---|---|---|
| E1 | No `FieldAccessException` | VERIFIED | 0 in `Editor.log` after joining the room; D8 fix confirmed |
| E2 | No freeze | PARTIAL | Countdown 3, 2, 1 and `Countdown -> Battle` logged on both devices; screens not confirmed |
| E3 | Movement synced | FAILED | Owner: nothing moved on either device. See D12 |
| E4 | Damage synced | FAILED | Owner: no hits or damage. Logged: 3 rejected attacks on the host (`12,00m > 2,2m` and Pulse Arc out of range), 0 deaths. Successful hits are not logged. See D12 |
| E5 | Same result after a real fight | FAILED | Phone `Battle -> Ended`, showed defeat and -10 Influence. Editor `Battle -> Overtime`, then `Overtime -> Ended` after the host left. See D11 |
| E6 | Server | VERIFIED | One `resolve`, `status` `resolved`, `forfeited_by` null, `duration_seconds` 90, Influence changed once. Final health is not stored in the database or logged by the server |
| E7 | Return to the map | PARTIAL | Both reloaded MainMap and both sent location afterwards. A new challenge was not tried |

**Was it a real fight? No.** Owner's report: no movement, no hits, no damage. The
host ended the match on time at 90 s without Overtime (only the Editor entered
it), and D11 explains the winner with no damage at all.

**Effects:** `aya3` Influence +15 (now 105), `miran` -10 (now 105), and `miran`
controlled by `aya3` until 23:06:50 UTC. Not reverted. D10: 0 `CurlError 52` in
this run; `Curl error 28` (2 s timeout) seen once on each device, source unknown.

Most likely explained (not reproduced): the location "rate-limited" log every
5 s on 2026-11-02 matches the phone and the Editor signed in to the same
account (the server allows one update per 4 s per account). The last log was
22:20:56; the owner then gave the phone its own account and none followed in
the 22:39 screenshot. Confirm in the next session: one account per device,
no "rate-limited" logs.

## Fixed on 2026-11-03 (prevention)

- `PHOTON_FUSION_AVAILABLE` committed in `ProjectSettings.asset` (it was
  laptop-only and a branch switch reset it), with a test that fails if it
  goes missing. PARTIAL until Unity re-saves the file on the laptop.
- Test: the NetworkPlayer NetworkObject must list every NetworkBehaviour (the
  list was empty in the repo until `2ed5b33`). Both tests fail on the old
  files.
- CI: `.github/workflows/backend-tests.yml`.
- Claude Code hook: `.claude/hooks/pre-push-tests.sh` blocks a Bash
  `git push` while tracked files are uncommitted or the backend tests fail.
  It does not see pushes made through GitHub MCP tools; CI covers those.
  `.gitattributes` keeps `*.sh` LF so the hook runs on Windows checkouts.

## How to record Unity evidence

Test Runner → EditMode (then PlayMode) → Run All → ⋮ → Export Results, or:

```
"C:\Program Files\Unity\Hub\Editor\6000.0.58f2\Editor\Unity.exe" -batchmode -projectPath C:\Projects\NfOUZ -runTests -testPlatform EditMode -testResults C:\Projects\editmode.xml
```

(close the Editor first; repeat with `PlayMode` and `playmode.xml`). Note the
commit (`git log -1 --oneline`) next to the result.

## Battle visuals tool (2026-11-14): UNCOMPILED, not run

Written in the cloud, so it has not been compiled or run; nothing in the
Battle scene has changed yet. `Assets/_Project/Editor/BattleVisualSetup.cs`
(Tools → NFOUZ → Battle Visuals, or batchmode
`-executeMethod Nfouz.EditorTools.BattleVisualSetup.ApplyBatch`) gives Battle
a procedural sky, a warm low sun with soft shadows, a trilight ambient, light
fog, and one global post-processing Volume (ACES tonemapping, low bloom,
small contrast and saturation lift, soft vignette) with post-processing and
FXAA on the battle camera. It touches no gameplay code. Run it on the laptop
only after the materials fix (`289d726`, laptop only) is merged and the third
battle has been played; then check frame rate on the Galaxy A16 before
keeping it, and add a scene check in `backend/tests/unity/` once Unity has
saved the scene. New test `editorCode.test.js`: any C# file using
`UnityEditor` must be editor-only (fails on a misplaced copy of this tool).

## Backend security fixes (2026-11-30): tests VERIFIED in the cloud, not run against a real database or Firebase

From the Well-Architected security review (code read, not a penetration test).

- **Database TLS:** with `DATABASE_SSL=true` the pool used
  `rejectUnauthorized: false`, so the server certificate was not checked and
  anyone on the network path could read or change database traffic
  (`src/config/database.js`). It now always verifies; a private CA (e.g. Cloud
  SQL) goes in the new optional `DATABASE_SSL_CA` (PEM, literal `\n`). Local
  `DATABASE_SSL=false` is unchanged. A database whose certificate is not
  trusted will now refuse to connect instead of connecting silently.
  Tests: `buildSslOptions()` in `tests/database.test.js`.
- **Dependencies:** `firebase-admin` 12 → 13.10.0 and `uuid` 9 → 11.1.1.
  `npm audit --omit=dev` went from 10 (1 high: `node-forge` RSA signature
  verification, via `firebase-admin`) to 8 moderate, 0 high. The 8 left are
  `uuid` < 11.1.1 inside `firebase-admin` 13's Google Cloud libraries; their
  fix is `firebase-admin` ≥ 14.4, which needs Node 22 (the Dockerfile and
  `engines` say Node 20), so it is not taken here.
- **Evidence:** `npm test` 36 suites / 501 tests passed in the cloud (Node 22).
  Not yet run: login and FCM against the real Firebase project on the laptop
  (`firebase-admin` 13 is a major version), and a TLS database connection.
- Pre-existing, not changed: `npm run lint` fails because there is no
  `eslint.config.js` for ESLint 9.

## Backend security fixes, part 2 (2026-11-30): tests VERIFIED in the cloud, not run on the laptop or a server

Items 3-5 of the same review. Tests: `backend/tests/securityHardening.test.js`.

- **Firebase credentials:** `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY`
  are now optional as a pair. Both set: the service-account key, as before
  (laptop `.env` unchanged). Neither: Application Default Credentials, so on
  Cloud Run the service's own identity is used and no key is stored. Only one
  set: startup fails. Side effect to know: with neither set and no ADC
  available, startup no longer fails; ID-token checks still work (they need
  only the project ID), but FCM sends fail at send time.
- **CORS:** with `NODE_ENV=production` and `CORS_ALLOWED_ORIGINS` unset, no
  browser origin is allowed (was `*`). Development default stays `*`. The
  Unity app is not a browser and is not affected.
- **trust proxy:** new `TRUST_PROXY_HOPS` (default 0 = trust none; Cloud Run 1),
  so `req.ip` is the client behind a proxy and `X-Forwarded-For` cannot be
  spoofed without one.
- **Per-player ceiling:** every authenticated request now also counts against
  `PLAYER_REQUESTS_PER_MINUTE` (default 300) per Firebase uid, applied inside
  `verifyFirebaseToken` after the token is verified. Covers routes that had no
  limiter (`/auth/register`, `resolve`, rescue, inventory, quests, friends,
  devices). In-memory, so per instance. No per-IP limit was added: many
  players can share one carrier IP.
- **Evidence:** `npm test` 37 suites / 511 tests passed (cloud, Node 22);
  production config smoke test in the cloud (ADC init, CORS `[]`, trust 0,
  half-set key rejected). Not yet run: a normal play session on the laptop to
  confirm no legitimate request reaches 300/min.

## Backend security fix, item 6 (2026-11-30): host signing secret no longer stored; tests VERIFIED in the cloud

- **Before:** each battle's HMAC host secret (`host_authority_secret`) was
  stored in plain text in `battles`. Anyone who could read the database could
  sign a result for a battle still in play.
- **Now:** new battles store `NULL` there. The secret is
  `HMAC-SHA256(BATTLE_SECRET_KEY, battle_id | match_nonce)`
  (`battleResultSignature.deriveSecret`), same 64-hex format, returned to the
  host in `POST /battle/challenge` exactly as before; the Unity client is
  unchanged. Battles created before this keep their stored secret and still
  verify. No migration.
- **New setting `BATTLE_SECRET_KEY`:** required in production (at least 32
  characters, the same on every instance). Unset on the laptop = a random key
  per server start, so a battle still open across a server restart can no
  longer be resolved (it expires as usual).
- **Evidence:** `npm test` 37 suites / 516 tests passed (cloud). Tests: derived
  secret in `battleResultSignature.test.js`, `battle.resolve.test.js` (null
  stored secret: derived accepted, other rejected), `battle.test.js` (INSERT
  writes NULL, response carries the derived secret).
  `tests/contract/db/challengeResponse.dbtest.js` updated but BLOCKED here
  (needs a database). Not yet run: a two-device battle reaching `resolve`.

## D11 + B1 server part (2026-11-30): tests VERIFIED in the cloud; Unity part not written

Owner decisions 2 and 3 (council v4). Council v4 §7.1 says no new cloud C#
on top of uncompiled C#, and `BattleVisualSetup.cs` (2026-11-14) is still
UNCOMPILED, so only the server half is done.

- **Migration `023_battle_max_health.sql`** (not yet applied to the laptop
  database: run `npm run migrate`): new nullable `battles.attacker_max_health`
  and `defender_max_health`; and every account whose `max_health` differs from
  its class base Health (Scout 80, Ranger 100, Titan 140) is corrected, with
  current health capped. Known effect: `aya3` (Scout stored 100/100) becomes
  80/80. Not reversible by a down migration.
- **Battle session:** `createChallenge` stores both players' `max_health` on
  the battle; `POST /battle/challenge`, `GET /battle/{id}` and the
  accept/decline answer return `attacker_max_health` and `defender_max_health`
  (null for older battles). The Unity DTOs do not read them yet (contract
  allowlist entry says so).
- **B1 check:** `resolveBattle` holds a result as `pending_review` (no
  Influence/Control) when a final health is above that player's stored max
  health. Battles created before 023 keep the general 160 check.
- **Evidence:** `npm test` 38 suites / 521 tests passed (cloud). New:
  `battle.resolve.test.js` (B1 held and not held), `battle.test.js` (INSERT
  carries 80/140 and the response has both fields),
  `maxHealthMigration.test.js` (migration class table equals
  `CLASS_BASE_STATS`). Not run: the migration on a real database, a battle.
- **Next, Unity (after the laptop compiles the earlier batch):** add both
  fields to `BattleSessionData` and `ChallengeAnswerData`; `BattleManager`
  uses them instead of the class table (D11); the host rejects a profile
  health above the server value in `RPC_SetProfile` (B1); then E5 on two
  devices.

## Remaining `npm audit` advisories (2026-11-30): left on purpose

The 8 moderate advisories are all `uuid` < 11.1.1 ("missing buffer bounds
check in v3/v5/v6 when buf is provided") inside `firebase-admin` 13's Google
Cloud libraries. Those libraries call only `uuid.v4`, so the flaw is not
reachable from this backend. The fix, `firebase-admin` 14, needs Node 22 and
removes the namespaced API this code uses (`admin.credential`,
`admin.auth()`, `admin.messaging()`, `admin.apps`); the unit tests mock
`firebase-admin`, so they pass while login and FCM would break. Tried in the
cloud and reverted. Do it as its own change (modular `firebase-admin/app`,
`/auth`, `/messaging` imports), with a login and push test on the laptop.

## Adversarial security pass (2026-11-30): findings

A second review, this time trying to break the backend as an attacker (code
read only; no live server, no database here). Scope: `backend/`. Most of the
hardening held. One concrete new bug fixed; the rest are recorded for a
decision.

### Fixed now
- **S1 — Username impersonation by letter case (migration 024, test
  `usernameUniqueness.test.js`).** `players.username` was `UNIQUE` but
  case-sensitive, while registration dedups on `lower(username)`. So the
  "no look-alike usernames" rule rested only on the app check, which has a
  check-then-insert race: two concurrent registrations of `Admin` and
  `admin` both pass the app check and both pass the case-sensitive UNIQUE,
  giving two look-alike accounts (impersonation). Fix: a UNIQUE index on
  `lower(username)`. Not run against a real database; migration 024 fails if
  the table already holds a case-collision (surfaces it instead of hiding
  it). UNCOMPILED/averified against Postgres.

### Recorded, need an owner decision (not fixed)
- **S2 — Host can fabricate a win without playing (the Host Mode core
  limit, wider than D9/D11/B1).** The attacker is always the Photon host and
  holds the only signing secret, so once a defender merely *accepts* a
  challenge, the attacker can submit a signed `attacker_win` with plausible
  numbers and take +15 Influence and 120-minute Control, even with no real
  fight. Nothing checks that real time passed: `duration_seconds` is a
  claimed number and a win can be posted ~1 s after acceptance (only
  `issued_at` must be recent, and the suspicious-fast floor is just 2 s).
  D9 covers "a result while one player is frozen"; D11/B1 cover health
  claims. The farming angle — pick nearby strangers, get an accept, bank
  Influence/Control — is the same Host Mode trust the owner accepted for
  Alpha (no prize competitions before dedicated servers). Flagged so the
  decision is explicit: either keep it and gate what Control/Influence is
  worth in Alpha, or add a minimum wall-clock check
  (`now - accepted_at >= duration_seconds - skew`) as a cheap partial brake.
- **S3 — Sybil via anonymous Firebase auth.** `verifyFirebaseToken` accepts
  any valid token from the project, including anonymous sign-in if it is
  enabled. All per-player limits (the new `PLAYER_REQUESTS_PER_MINUTE`, the
  per-route limiters, rescue/day caps) key on the Firebase uid, so an
  attacker who can mint uids cheaply bypasses them and can register many
  accounts. Decision needed: disable anonymous auth for the project, or
  require `email_verified` in the middleware, or accept it for Alpha.
- **S4 — Legacy battles keep the 160 health check.** Battles created before
  migration 023 have null stored max health, so B1 falls back to the general
  160 threshold; a Scout (real max 80) could claim up to 159 on such a
  battle without being held for review. Self-clears once old in-progress
  battles end; no action needed if 023 is applied before real players.

### Looked at and found solid
Player ownership is always resolved from the verified token, never the body
(player/friend/inventory/sos). SQL is parameterized and ids are UUID-checked
before they reach Postgres. Rescue guard-battle outcome is server-rolled and
never trusts the client; the guard token is single-use. Credits/control
economy has caps and idempotency. SOS has an ownership/eligibility gate
(no IDOR). Friend accept enforces request direction. Location has a 300 km/h
anti-spoof and coarse-grids far players. Battle resolve verifies signature,
participants, nonce, event_seq replay, expiry, and outcome/health
contradictions. GPS spoofing to stand next to a victim remains inherent to
any location game and is bounded, not eliminated, by the speed check.

## External-attacker security pass (2026-11-30): findings

A third review, from the viewpoint of an outside hacker breaching the system
(not a player cheating). Code read only; no live server here. Scope:
`backend/`.

### The real perimeter (most important, by design — not a code bug)
Every protected route trusts a Firebase ID token. The Firebase **client API
key is public** (it ships in the app), and Google's Identity Toolkit
sign-up/sign-in endpoints are callable by anyone with it. So "authenticated"
here means "anyone on the internet who called Firebase sign-up", not "a
vetted user". The backend enforces **no App Check and no email_verified**, so
an attacker self-provisions valid tokens and reaches every authenticated
endpoint. Everything below assumes the attacker already holds a token.
Decision needed (infra, not code): enable Firebase **App Check** (ties tokens
to the real app binary — the strongest single control here), require
`email_verified`, and disable anonymous sign-in. Same root as S3 (Sybil).

### Fixed now
- **H1 — Unauthenticated /health DoS and recon.** `/health` was the one route
  with no auth and no rate limit, and it ran a real DB round trip
  (`SELECT 1`) plus a Firebase check on **every** call. A flood turned
  straight into connection-pool load (pool max 10) and could starve real
  traffic; the body also disclosed uptime and which dependency was down. Fix:
  the dependency snapshot is cached for `HEALTH_CHECK_CACHE_SECONDS` (5s;
  probes within the window touch neither DB nor Firebase), and a per-IP
  limiter (`HEALTH_REQUESTS_PER_MINUTE`, 60) sits in front. Tests:
  `healthHardening.test.js`. Not run against a real server.

### Recorded, need a decision (not fixed)
- **H2 — Rate limits are per-instance and in-memory.** Every limiter (the new
  per-player and per-IP ones included) uses express-rate-limit's default
  memory store. On Cloud Run with N instances an attacker's allowance is
  multiplied by N, and every limit resets on deploy/restart. For real abuse
  resistance the limiters need a shared store (e.g. Redis/Memorystore) once
  more than one instance runs. Fine for a single-instance Alpha.
- **H3 — ID-token revocation not checked.** `verifyIdToken(idToken)` runs
  without `checkRevoked: true`, so a stolen or post-ban token stays valid
  until it expires (up to ~1 hour). `checkRevoked` adds a Firebase lookup per
  request; decide whether to pay it (at least on sensitive routes) or accept
  the 1-hour window for Alpha.
- **H4 — No request/socket timeout.** `app.listen` sets no `server.timeout`
  or `headersTimeout`, so a slow-loris client can hold a connection (and,
  behind it, resources) open. Set a timeout once the backend faces the
  public internet.

### Looked at and found solid (external-attacker angle)
No SQL injection: every query is parameterized, and the only interpolated SQL
fragments are server-side constants (`NEW_INFLUENCE_SQL`, the rank CASE built
from frozen `RANK_TIERS`) or a column name chosen from a fixed ternary on a
server-derived `side` — never request data. No SSRF: the backend makes no
request to a client-supplied URL (FCM goes to Google only). Logs carry no
tokens, request bodies, secrets or FCM tokens; FCM error codes are
sanitized. The error handler returns a generic 500 with no stack or internals.
The API is Bearer-token, not cookie, so CSRF does not apply; CORS is closed in
production. Request body capped at 1 MB. Signature comparison is timing-safe.
Secrets are not committed and `.gitignore` covers them; the DB secret can now
be kept out of env via ADC and the battle secret is derived, not stored.
