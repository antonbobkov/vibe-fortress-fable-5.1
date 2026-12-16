# T-1259 — Cavern monsters never move, and a dig beside them stays "threatened" forever

**Closed:** 2026-12-16, in 0b7afa013.

**Source:** play-test 17 (`reports/audits/2026-12-16-playtest-17.md`, finding 2) · **Size:** M · **Needs:** — · **Status:** open

## Why

At Silverstair (a three-year save, played under today's code), all 19 cavern monsters (`hostile:cavern`: cave crawlers, cave spiders, a stalker, trolls) stood on the same tile for 20+ game days. Each read `behaviorState: 'wander'` with no path, and two `step(600)` calls in a row moved none. Cavern fauna (mole hounds, newts, glow beetles) moved and fought normally.

`docs/02-systems/18-threats-monsters-and-raids.md` § Cavern monsters says "Monsters wander their cavern". Here they never do (`reports/audits/2026-12-16-playtest-17/cavern-crawlers-still.webp`: three crawlers on the same three tiles in every frame of a 48 s clip at 4×).

What I saw:

- Many sit on tiny walkable pockets of their own (pathing labels with 1, 2 or 4 tiles: the caverns are broken into many pockets). Those cannot move and that is fine.
- The three cave crawlers at z19 share a pocket of 71 walkable tiles and still do not move.
- `pickRandomCavernTileInBand` (`src/systems/threats/caverns.ts` ~874) picks any floor tile within 10 tiles on the same level, without checking the pathing label. Most picks in a fragmented cavern are in another pocket, and the walk to them may fail every time. That may be all of it, or the save's older state may play a part (the monster records are rebuilt on load, `src/systems/threats/index.ts` ~817).

The result in play: I dug a corridor toward the crawlers at z19. The last tile, next to them, waits as "Dig (15,23,z19) threatened" in Jobs, for ever. The crawlers never come out and the miner never goes in. A stalemate with no hint how to end it.

## What to do

- First reproduce on a fresh game (on Actions): open cavern 1 and watch a monster for 10 days. If they wander there, the cause is the old save; say so here and close as noted.
- Pick wander tiles from the monster's own pathing label (`labelOf(i, 'walker')` equal to its own), so a pick is always reachable.
- A monster whose pocket is a single tile may stay put; that is the cavern's shape.
- Consider a Jobs hint for a long-threatened job ("a cave crawler stands by it: station a squad there").

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § Cavern monsters: "wander their cavern" may say "within the walkable region they stand on".

## Tests

- A unit test: a cavern monster in a region of 70 tiles next to other unconnected pockets moves within 600 ticks.
- A unit test: every wander tile picked has the monster's own walker label.

## Findings

- **A fresh game freezes them too; not the old save.** `test/perf/t1259_cavern_wander_probe.test.ts` on Actions (run 49863605800, master `d3edc018`): three three-year seeds freshly generated with the real embark, every cavern monster woken as a breach wakes it, ten days played. Of 42 monsters, the 35 in a pocket of more than one tile (21 crawlers, 6 spiders, 5 stalkers, 3 trolls) all stood on their first tile for the ten days, `wander` with a walk target; the other 7 stand in pockets of one tile.
- **The cause is the wander step, not only its pick.** The wander called `walkTo` once, to begin a walk, and never again while the walk was there: `walkTo` is what reads the path result and moves the mover along it, so the walk stayed `pending` for ever and the monster stood still (`behaviorState: 'wander'` with no path, as play-test 17 saw). Only the seek and return steps, which call `walkTo` each tick, moved a monster. The pick's missing label check came on top: in a cavern broken into pockets, most picks lay in another pocket.

- **After the fix** (the same probe, run 49869941157): 33 of the 35 moved; the monsters in the pockets of 68 and 72 tiles stood on 52 to 58 tiles in ten days and went 11 to 14 tiles from their start. The two that stood still are crawlers in pockets of two tiles whose other tile the pick does not take (it takes dry floor only, not a stair, ramp or wet tile), so they have nowhere to go.
- The flat-test world hashes do not move: their cavern monsters sleep.

## Decision

- **Wander goes on each tick and picks only reachable tiles.** While a wander walk is in the band, the step calls `walkTo` with it each tick; when it arrives or fails, the next tick picks another tile. The pick takes floor tiles of the monster's own walker label on its level within ten tiles, never its own tile; a pocket of one tile gives none and the monster stays put. Spec: 18 § Cavern monsters ("within the walkable region they stand on").
- **A dig threatened by a cavern monster stays blocked while the threat is real; no timeout, no new hint.** 11's rule blocks a job only while the remembered hostile lives within `THREAT_RADIUS` of every stand tile and can come at each (its walker label is that of the tile or of a tile beside it). Melee strikes any of the eight tiles around, across a corner too, so such a monster can step beside the miner and strike: the block is not for a creature that can never reach it, and a timeout would send a miner to dig beside a crawler. The stalemate of play-test 17 was the frozen monster: a wandering one leaves `THREAT_RADIUS` of the stand tiles and the dig is offered again at the block's next retry (pinned by the third test below), and a squad stationed at the corridor's end can come at it whenever it steps beside the corridor. The Jobs panel already names the hostile and says what ends the wait ("Threatened: a cave crawler at (14,23,z19). Nobody works here until it is gone."), so no hint was added.

## Progress

- Probe committed (`e5704819`), run 49863605800: before the fix, 35 of 35 monsters in pockets over one tile never moved in 10 days.
- After the fix, run 49869941157: 33 of 35 moved (above).
- Fix in `src/systems/threats/caverns.ts`; tests `test/unit/threats/t1259-cavern-wander.test.ts` (each of the first two fails without its half of the fix; the third fails without the walk going on).
- World hashes and every golden unchanged (the hashed flat-test runs have no awake cavern monster).
- Paired sweep: run 49870040736 (`097251b5`) against master's sweep 49790006199 (`de94e091`, the same game code as `d3edc018`): pass over 79 of 80; `three-years-p2-5` at shift 150 crashed in the three-year script (`lookBeforeAllClear` read a hole in the watch list: its south post is made before the north one when the north door is built later). The script now skips the hole (`0fb75fa5`, which changes nothing where there is no hole), and that seed-shift was played again on it (run 49886219600, 65 living, 11 deaths). All 80 paired (`sweep:compare` over the two runs' files): **pass**, deaths −7.5 (± 12.54, −0.6 noises), living +31 (± 35.6, +0.87 noises), deaths up in 25 seed-shifts and down in 25; 78 of 80 timelines moved.

