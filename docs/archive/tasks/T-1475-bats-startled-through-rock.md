# T-1475 — A roost's bats never rest: a cave crawler sealed in the rock a level below startles them all season

**Closed:** 2026-12-23, in 60f946c3f.

**Source:** play-test 31 (`reports/audits/2026-12-23-playtest-31.md`, finding 3) · **Severity:** minor — the colony is never seen hanging at its roost or flitting at night, the two things § Fliers draws them doing · **Size:** S · **Needs:** a decision (what may startle a bat) · **Status:** open

## Why

Cloudcrag (`deep-5225-1` (33,33), alpine, peril 1), graphics and glyph modes, 1920 × 1080. A stair dug from (23,49,34) breached cavern 1 on Day 2 of Spring; an hour later "Bats. Hundreds of them." and six cave bats came to the roost at (21,49,21). From then to the end of Summer 1 every one of them was "Wild, fleeing" in the Units list, all day and all night, and the log of `CreatureFled` events shows them fleeing again every two to five hours from the same creature: a cave crawler, `stealthed`, `unheralded`, wandering at (21,46,20) to (21,47,20), a level under the roost's floor in a pocket of its own (the Threats panel: "13 cave crawlers (no way in)").

§ Fliers: "A dwarf, a hostile or a carnivore that does not fly within `BAT_STARTLE_RADIUS` (Chebyshev, any level) startles it." Any level, through rock, by a monster nobody has seen. So the colony spends the game in the air over its roost (`flee` flits about the roost for `BAT_STARTLE_TICKS`, 300), and "Hanging at its roost." (Look) and the night flits never show. Players who find a roost will see six bats circling and never know why.

## What to do

Decide what startles a bat:

- **A. Only what could reach it.** The startler must be in the bat's walker region or in its line of sight (22's sight rule); rock between them stops it. Pro: one check, and the bats rest. Con: a monster in the next cave over no longer stirs them.
- **B. Not a stealthed creature.** Pro: the sealed crawler (and an ambush) stop counting. Con: a stealthed raider walking under the roost would not be given away by the bats, which might be a nice tell.
- **C. Keep it, but say so.** Look on a startled bat names what startled it ("startled by something below"). Pro: a tell for a hidden monster. Con: the bats still never rest.

My pick: **A** (a level of rock is a wall to a bat's ears too).

## Spec

- `docs/02-systems/08-animals-and-domestication.md` (§ Fliers: cave bats, the startle rule; `BAT_STARTLE_RADIUS`).

## Tests

- A world test: a roost colony at rest with a cave crawler in a sealed pocket within four tiles a level below: after a day the bats are at their roost, asleep by day.
- The same crawler in the roost's open cavern within four tiles: the colony flees.

## Decision

2026-12-23 (t-pt31-minors): **A**, as the work file picked. A startler within `BAT_STARTLE_RADIUS` counts only if it could reach the bat or the bat sees it: it may walk, by its own movement class, to the ground under the bat (22's connectivity labels; fliers have none, so a flier counts wherever it may be), or it is in the bat's line of sight (22). A crawler sealed in a pocket under the roost leaves the colony be; one in the roost's cave still flushes it. 08 § Fliers.

Also (noted in play-test 31, unfiled): a crag eagle's count of dives (`Wild.swoops`, "made since it was last fed") was never reset by a kill, so a fed eagle that grew hungry again left after fewer than `SWOOPS_BEFORE_LEAVING` dives unfed. A kill that feeds a predator now clears it (and a roost predator's blood-drawing bite, which feeds it, too). 08 § Fliers says so.

Test: `test/unit/animals/t-1475-bats-startle.test.ts` (both fail without the fixes).

Verified 2026-12-23: ci.yml run 51319666959 green on 02fad5803 (e2e: 64 passed); world hashes unchanged; paired sweep measure.yml run 51319671109 against base 51274741427: pass (deaths +2.5, ± 2.06; living +4.25, ± 5.53; 11 of 80 timelines moved).
