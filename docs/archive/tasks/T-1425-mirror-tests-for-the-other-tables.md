# T-1425 — Mirror tests for the tuning tables of 09, 19, 20, 21 and 22, and pins for the trade and immigration numbers no test names

**Closed:** 2026-12-23, in b90dbc1be.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** S (the mirrors), M (the pins) · **Status:** open

## Why

The tuning tables of 01–08, 10, 11, 13, 14 and 25 are checked against their constants files by a test (`test/unit/system-constants.ts`); 12's in part. 15–18 have files of their own. The tables of 09 (22 rows), 19 (10), 20 (48), 21 (22) and 22 (11) are checked by nothing: their values agree with the constants today (the audit compared every row), but a drift on either side would pass. Worse, these constants are named in no test at all, so neither their value nor the behaviour at that value is pinned:

- **09**: `NETTLE_STING_PERMILLE`, `AMMO_FETCH`, `HUNT_GIVE_UP_TICKS` (unused, see [T-NEW hunt give-up](T-1406-hunt-give-up-out-of-sight.md)), `CORPSE_WAIT_TICKS`, `MIN_FISHING_TILES`, `FISH_TICKS`, `FISH_BASE_PERMILLE`, `FISH_PER_SKILL`, `FISH_RETRY_TICKS`, `BUTCHER_TICKS`, `MEAT_PER_SIZE`, `HIDE_MIN_SIZE`, `BONE_PER_SIZE`, `FAT_PER_SIZE`, `SKULL_MIN_SIZE`, `BUTCHER_ROT_LIMIT`.
- **19**: `STONE_FALL_DAMAGE`, `TRAP_SKILL`, `CAGE_MAX_SIZE`, `RETREAT_SEARCH_LIMIT`.
- **20**: `CARAVAN_BAN_REP`, `WEATHER_SKIP_PERMILLE`, `MERCHANTS_MIN`/`MAX`, `GUARDS_BASE`, `GUARDS_PER_PERIL`, `PACK_VALUE`, `MERCHANT_MARKUP`, `MARGIN_BASE`, `MARGIN_MIN`, `MARGIN_PER_SKILL`, `MARGIN_REP_DIVISOR`, `TRADE_XP`, `REQUEST_AFFORD_MIN`, `CARAVAN_LEAVING_WARN_DAYS`, `TRADE_REPUTATION_VALUE`, `TRADE_REPUTATION_BIG`, `TRADE_REPUTATION_BIG_DELTA`, `GIFT_REPUTATION_VALUE`, `GIFT_REPUTATION_CAP`, `DEEPSILVER_SALE_REP`, `TRADER_AWAY_TICKS`, `CARAVAN_GAP_SEARCH_TILES`, `RAIDING`.
- **21**: `IMMIGRATION_SPIRIT_MIN`, `WEALTH_PER_WAVE`, `WEALTH_PER_IMMIGRANT`, `SPIRIT_SIZE_STEP` (all four measured in October, and none tested), `REP_PER_IMMIGRANT`, `UNCOVERED_WEIGHT`, `PEASANT_PERMILLE`, `PRIMARY_MIN`/`MAX`, `FAMILY_PERMILLE`, `CHILDREN_MAX`, `PET_PERMILLE`, `TOOL_STOCK_MIN`, `ARRIVAL_INTERVAL_TICKS`.
- **22**: `PATH_CONCURRENT`, `PATH_CACHE_SIZE`, `FIRE_LINE_STEP_COST`.

The trade margin and the wave size are the ones a player feels most: every purchase at the depot, and every wave.

## What to do

- Add the five tables to the mirror tests (20's `RAIDING` and `OIL_STREAM` and 21's `IMMIGRANT_TOOL_METAL` are words: check them by hand as `studies.test.ts` does `STUDIES_AT_EMBARK`).
- Behaviour tests at literal values for the trade margin (Broker at skill 0 and 10, reputation −20, 0 and 60), a merchant's price, guards by peril, the wave size from a known spirit and wealth, and a butchered animal's yields by size.

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md`, `19-defense-and-traps.md`, `20-trade-and-caravans.md`, `21-immigration.md`, `22-pathfinding-and-spatial.md` § Tuning constants.

## Tests

As above; none should change a world hash.

## Decision

- Every numeric row of 09, 19, 20, 21 and 22 agrees with its constant, and the word rows (`BUTCHER_ROT_LIMIT` "stage 2", `RAIDING`, `OIL_STREAM`, `IMMIGRANT_TOOL_METAL`) with theirs; no fix was needed.

## Progress

Done on t-pins-1222b: `test/unit/t1425-tuning-mirrors.test.ts` (13 tests): the five mirrors and the word rows; the margin at skill 0 and 10 and reputation −20, 0, 60 and its 3% floor; the merchants' price and a trade's required value; guards by peril and the pass; pack animals per 800; a trade's and a gift's reputation; the wave size from wealth, spirit tier, reputation, the cap and winter; butchery's yields at sizes 8 to 150, a juvenile's, a rotten corpse's and the field's 60%.

ci.yml run 51278927976 green on e80bb936b (e2e: 64 passed).
