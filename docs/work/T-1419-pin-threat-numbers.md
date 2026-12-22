# T-1419 — Pin the threat numbers: 18's table, the schedule rows, cavern monsters and morale

**Source:** [the spec numbers audit of 2026-12-22](../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** M · **Status:** open

## Why

18 has the largest tuning table of the simulation (86 rows) and no mirror test: the values agree with the constants today, but nothing would notice a drift. Most of its tests use the constants by name, so a changed value moves the test with it. Numbers a player feels that no test pins, by value or by behaviour at that value:

- **Schedule rows** (`threat-schedules.md`): interval, base, perRenown and max of the thief, bandit and ambush rows at perils 0, 2 and 4; the raid rows at perils 1, 2 and 4 apart from their earliest dates and the peril-2 max; the peril-4 siege row (18 / 0.50 / 40, 168–224, year 2 autumn); the thief and bandit earliest dates. (Pinned: the peril-3 raid and siege rows, the peril-3 ambush max, the peril-2 raid max, the raid earliest dates at perils 1, 2 and 4.)
- **Siege trollkin**: `3 + renown / 12` at peril 4, its max 8 and the peril-3 max 6; the twilight halving for anything but raids.
- **Cavern monsters**: caps 10/3/6/4 and daily respawn 80/30/60/40‰; the `fungal_depths` ×1.5; wander radius 10; `CAVE_SEEK_RADIUS` 30, `CAVE_RETURN_TICKS` 600, `WEB_TICKS` 100. The initial counts (2 packs of 3–5, 2 spiders, 3 stalkers, 2 trolls) are literals in `caverns.ts`; the content table's `initial` column is exported and never read.
- **Morale**: start values for siege (100), ambush (75) and bandits (60); `MORALE_BREAK` 20, `MORALE_TRAP` 3, `MORALE_OWN_FIRE` 2, `MORALE_FOE_FELLED` 5, `MORALE_LOOT` 2.
- **Renown**: every `RENOWN_*` but `RENOWN_PERIL_STEP` (goods divisor 700, food 10%, population weight 0.2, trade divisor 400 over 112 days, smoothing 28 days, vault 10, portable cap 20).
- **Party AI**: `LOITER_DAYS_RAID`/`SIEGE` 2/5, `ENGAGE_IDLE`/`STALL`/`STALEMATE_TICKS` 150/600/2400, `THIEF_WAIT_DAYS` 1, `STEAL_MAX_SIZE`, `LOOT_RADIUS`, `FOLLOW_RADIUS` 4, `ARRIVAL_SPREAD`, `ARRIVAL_TICKS` 100, `RETREAT_STUCK_TICKS`, `RETREAT_GIVE_UP_DAYS`, `PARTY_HISTORY_DAYS`.
- **Stealth**: `SPOT_RADIUS` 6, `SPOT_RADIUS_DOG` 10.
- **Siege breakers**: `BREAKER_HOLD_DAYS`, `BREACH_REPLAN_TICKS`, `PICK_HEAR_RADIUS` (the test's listeners stand at 2), `WRONG_DOOR_ODDS`, `SAPPER_START_RADIUS`, `TUNNEL_MAX_TILES`, `TUNNEL_CLOSE_TILES`, the `ROCKGNAW_LOOSE_*` and `ROCKGNAW_DRIVE_RADIUS`, `POWDER_PACK_TICKS` 1200, `POWDER_ROCK_TILES`, `POWDER_WITH_ROCKGNAW_YEAR`, `POWDER_STEP_BACK`.
- **The Deep**: `HOLLOW_WAVE_DAYS` 28, `VAULT_HOLLOW_TILES` 6.

## What to do

- Add 18 to the mirror tests (`tuningConstants('02-systems/18-…')` against `threats/constants.ts`; the object-valued rows `MORALE_START`, `MORALE_CASUALTY`, `HEXER_FIRST_YEAR` and `DEEP_THRESHOLDS` need the reader to parse "a 1, b 2" cells, or a hand check).
- A content test that reads each schedule row and each cavern monster row from `threat-schedules.md` and compares the exported JSON field by field (the export check compares bytes with the export, not the export with intent), and that `caverns.ts` starts each cavern with the table's initial count.
- Behaviour tests at the value for the five with the most play: morale break at 20 (a party at 21 holds, at 19 flees), spotting at 6 and 10 tiles (5 and 7, 9 and 11), loitering 2 and 5 days, renown from a known wealth and population, the siege trollkin count at renown 0, 60 and 120.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § Tuning constants; `docs/03-content/threat-schedules.md`.

## Tests

As above; none should change a world hash.
