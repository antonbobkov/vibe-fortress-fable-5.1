# T-1482 — Unquiet dead, step zero: dawnbound, mindless, bloodless, bodiless and the risings table

**Closed:** 2026-12-23, in 3d05f5ef4.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#zero) · **Size:** M · **Needs:** — · **Status:** open

## What to do

- Section 3 whole: the flag words, `bones`, `namedGlyph`, `Party.mindless`, the risings table with its first row, each exception replaced.
- The wording slips of section 8 (14, 15, 16, 18, 19), and what a caged restless dead does at dawn, written down as it is today.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- Nothing changes in play: golden files byte-identical, `th_restless` unchanged, and `th_restless_columns` with equal hashes before and after.

## Decision

Where the design's section 3 and the game differ, the game was kept, so that nothing moves:

- The restless dead have never had a party (`partyId` 0), so the risings table has a `party` column: `no` for them, `yes` for a row whose dead come as one party of purpose `restless`.
- They flee today: with no party, one below half its blood runs for the map's edge. So "a mindless member never flees" holds for the members of a mindless party. Making it hold for all is one line in `memberThink` (`ai.ts` § 3b), to be measured.
- The dead that rose on autumn's last night have never been laid to rest (the dawn was read in autumn only). Kept: a species that rises only in a season is laid to rest only in it. The fix is to drop that filter in `layToRest` (`risings.ts`).
- One caged at dawn: written down in 18 § Party composition as it is today. It dies in the cage, its bones fall at tile 0, its weapon is lost with it and the cage stays occupied. A bug to fix apart.
- `Party.mindless` is no field: `mindlessParty(P, ctx)` asks the living members each time, so there is nothing to work out at a load.
- They are `hostile:undead` and not `wild`, so 16 § Concepts says that, and has no clause for a wild creature with a `Hostile` component (the code has no such rule).
- `namedGlyph` is the hostile table's column `named`; `bodiless` is copied onto the creature at its spawn (`Creature.bodiless`, optional), so core and every system can ask without the registry.
- A `bodiless` creature dies only of `faded` or `dawn`; a `noCorpse` death's bones and kit are laid down by 13, a dawn's by 18.

## Progress

- `th_restless_columns`: the world hash every 100 ticks (53 of them) and the log of deaths, traps, cages and flights are byte-identical on the commit before the change (bd187212d) and after it: md5 `31cdb3110d3b0bff74bb8e0051523b55` of the hashes. `hashes` of `test/scenarios/th_restless_columns.scenario.ts` gives them.
- The exported `restless_dead` row differs by `dawnbound`, `mindless` and `bones` only.
- Tests: `test/unit/threats/t1482-dead-columns.test.ts`, each word and column on rows made there, and a second rising with a schedule, a ground of its own and a party.
- Sweep: skipped (light-testing week).
- For the next kinds of dead: a row in threat-schedules.md § The dead who rise; a night by name in `RISING_SCHEDULES` and a ground by name in `RISING_PLACES` (`src/systems/threats/risings.ts`), the ground also in the schema's `where`.
