# T-1259 — Cavern monsters never move, and a dig beside them stays "threatened" forever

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
