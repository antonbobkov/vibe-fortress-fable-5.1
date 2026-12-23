# T-1424 — Pin the room value, quality roll and workshop numbers of 14 and 12

**Closed:** 2026-12-23, in b90dbc1be.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** M · **Status:** open

## Why

14's tuning table is mirrored; 12's is only in part (five study constants and `STUDIES_AT_EMBARK`). Numbers a player feels that no test would catch:

1. **The quality roll** `skill × 5 + rng(0, 40)` (`workshops/quality.ts`): `quality.test.ts` checks the bounds at level 0, and its distribution test builds its expectation from `qualityForRoll` itself. A second copy of the formula in `terrain/rules/engrave.ts` (engraving and 07's plants) is pinned only weakly, and nothing ties the two copies.
2. **Room tiers** 150, 400 and 1,000 (`roomTiers.json`, `rooms.ts` `tierOf`): t805 pins only 20 and 60.
3. **Room score terms** (`rooms.ts` `score()`): an engraved floor 3 + quality, smoothed 3, an engraved wall 2 + quality / 2, smoothed 2; furniture at item value / 10, a statue ×2, a poor item 0, held items / 10; a constructed floor at its material's value, a metal block at bar value / 5 (natural stone 1 and size are pinned).
4. **Deconstruction** takes half the build time, wrecks too: no test. The drawbridge's build ticks and wealth by footprint tiles.
5. **The pallet**: no skill speed and no experience (t551 checks labour, ticks and rest).
6. **12's rows**: `ORDER_AHEAD_TICKS` 100 (no test names it), `MAGMA_POWER_LEVEL` 4 (tests move with it), `HALF_FUELS_PER_JOB` 2, `SMOKEHOUSE_HUNGER` 5 and `OUT_OF_REACH_RETRY_TICKS` 100 (relative only), `FOOD_KEPT_DRINK_DAYS_PER_UNIT` 3 (fails only if lowered), `MELT_RETURN_PERCENT` 60 ("5 bars → 3" holds for 60–79).
7. **Work orders**: quantity and threshold 1–999 (literals in `orders.ts`); the pit's 3 levels (`build.ts`): a 3-level fall is shown, a 2-level one is not tested.

## What to do

- Mirror all of 12's numeric rows (`tuningConstants('02-systems/12-…')` against `workshops/constants.ts`).
- One quality-roll function, used by workshops and engraving, with a test at levels 0, 5 and 10 on fixed rolls (level 5 and roll 30 give 55).
- Unit tests of a room's score with each tile, wall and furniture term at literal values, and of tiers at 149/150, 399/400, 999/1000.
- Tests at the value for 4–7 (deconstruct time; melt of 5 bars at 60%: 3, and of 10 bars: 6).

## Spec

- `docs/02-systems/12-workshops-and-professions.md` § Quality, § Tuning constants; `docs/02-systems/14-buildings-and-rooms.md` § Rooms and quality, § Wrecks.

## Tests

As above; none should change a world hash.

## Decision

- **One quality roll.** `terrain/rules/engrave.ts` re-exports 12's `rollQuality` (`workshops/quality.ts`); engraving and 07's plants roll by it. The two copies drew the same `rng.int(0, 40)`, so no world hash moves.
- **A melt of 10 bars cannot be made**: a bar stacks to 5. The melt is pinned on a stack of 5 bars (3), of 2 (1), a 4-bar breastplate (2), a 3-bar mail shirt (1) and a 2-bar axe (1).
- Code and spec agree on every number pinned; no mismatch found.

## Progress

Done on t-pins-1222b: `test/unit/t1424-rooms-and-workshop-numbers.test.ts` (10 tests): 12's mirror; the roll at levels 0, 5 and 10 on fixed draws (level 5, draw 30: fine) and engraving's roll being 12's; tiers at 19/20, 59/60, 149/150, 399/400, 999/1000; the score's terms (rough 1, smoothed 3, engraved 3 + quality, a granite floor 2, an iron one 3; walls 2 and 2 + quality / 2; a fine chair 0.9, a fine statue 7.2, a poor chair 0); a workshop's and a drawbridge's deconstruction at half (and the bridge's build by its tiles); the pallet's skill-less build; the melts; orders of 1 and 999 taken, 0 and 1,000 refused; a raised bridge over 2 open levels moves a creature aside and over 3 drops it. Not pinned: a held item's tenth (bedding) and a bridge's wealth by its tiles.

ci.yml run 51278927976 green on e80bb936b (e2e: 64 passed).
