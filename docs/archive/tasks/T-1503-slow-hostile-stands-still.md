# T-1503 — A hostile slower than its quarry stands still for as long as the quarry walks

**Closed:** 2026-12-23, in 100a1a4de.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 1) · **Severity:** major — the drowned and the revenant were seen to freeze in the open while the dwarf they hunt walked past · **Size:** M · **Needs:** nothing · **Status:** open

## Why

Thunderrest (`test-1` region 1262), Summer 13 of Year 1, a mist night. Egil walks from (56,34) toward (53,28); the drowned dead that hunts him stands at (53,26) and does not take one step from tick 49139 to 49188. Traced: its `Motion.pathId` changes as Egil steps (1368 to 1374), its `progress` climbs to 630 to 720 of the 1000 a step costs, then falls to 0. Borin the revenant (speed 0.12) froze the same way at (34,40) on Autumn 1. On screen the dead stand like posts until the dwarf stops, and only then come on.

Combat calls `walkTo(id, tileT, 'combat')` with the quarry's present tile every tick (`src/systems/combat/index.ts`, about line 693). When the target tile is new, `walkTo` (`src/core/movement.ts`, about line 249) calls `stopWalking`, which clears the path and its `progress`, asks for a new path and returns `pending`; `follow` starts that one at `progress: 0`. A mover whose step takes longer than its quarry's never finishes one: at speed 0.09 a step is about 12 ticks, against about 8 for a dwarf. By their rows the restless dead (0.09), the risen (0.09) and the barrow wight (0.105) should be caught by it too; only the drowned and the revenant were traced. A faster hostile should lose part of a step at each tile its quarry takes, and so be slower than its row says; that was not measured.

## What to do

Keep the part of a step already walked when a walk is pointed at a new target: go on along the old path while the new one is pending (toward where the quarry was, which is right for a mindless thing), and carry `progress` over when the new path is followed. Decide which movers this holds for (every `walkTo` caller, or only the `combat` urgency), and measure: slow hostiles become more dangerous, and T-1495 measures the dead.

## Spec

- `docs/02-systems/22-pathfinding-and-spatial.md` (§ the movement helper, `moveAlongPath` and `walkTo`): say what a new target does to `progress`.
- `docs/02-systems/18-threats-monsters-and-raids.md` § Mist nights: "slow, `mindless`", which is not still.

## Tests

- Movement: a mover at speed 0.09 whose target moves one tile every 8 ticks steps at its own rate.
- Combat: a `drowned_dead` ten tiles from a dwarf that walks along a wall follows it, and is never on one tile for two of its own steps while it has a way.

## Decision

- The rule is the movement helper's, for every `walkTo` caller, and turns on the target and not on the urgency: a target one step from the last is the same quarry walking. Then the mover goes on along the old path until the next one is found, and carries its part-step over. A target further off is another errand, and begins afresh as before, so a marksdwarf that turns from its target to a kiting tile, or a dwarf that turns to flee, takes no step toward what it leaves.
- A new path that turns the mover round (its next tile neither the old one nor beside it) begins the step afresh. A blocked old path is dropped and the mover waits for the new one.
- It held for more than the dead: against a dwarf at 0.15 every hunter up to 0.165 stood still (trollkin, bandits, the Gloam's warriors), and a faster one went at the dwarf's pace at best. A party's followers were caught by it too, behind their captain.

Rate reached behind a quarry that walks a straight line at 0.15, as a share of the mover's own speed, over 300 ticks:

| speed | who | before | after |
|---|---|---|---|
| 0.09 | restless and drowned dead, risen | 0 | 0.96 |
| 0.105 | barrow wight, rockgnaw, stone warden | 0 | 0.98 |
| 0.12 | revenant | 0 | 0.97 |
| 0.135 | trollkin, troll | 0 | 0.99 |
| 0.165 | Gloam warrior, captain; bandit | 0 | 0.99 |
| 0.18 | Gloam archer, picklock | 0.56 | 0.98 |
| 0.21 | cave crawler | 0.71 | 0.98 |
| 0.225 | snatcher, hollow crawler | 0.67 | 0.99 |

(What is missing after is the first tick and the part of a step still in hand.)

A raid of 9 on the flat test map, 200 ticks after its captain came: he had walked 32 tiles, and the eight others were 31 to 32 tiles behind him before, 4 to 14 after. When he came to the walls they were 10 to 18 behind before, 4 after.

**The held shot** (its own commit). With wolves that keep up with a soldier who walks, the owner's squad lost 6 fighters to its own bolts in 48 fights against six wolves and 19 against twelve, over T-544's limits. A trace of every own bolt that wounded: 27 of 30 (twelve wolves) struck a soldier who already stood one or two tiles behind the target, on the ray, when the bolt was shot. So a shooter's held shot now also looks `HELD_SHOT_TILES_PAST` (2) tiles past its target (16 § Ranged resolution, Held shot): 1 and 2 dead in the same fights. At a reach of 1 the dead are as many; 2 is taken because three of the bolts landed there.

The hold costs a siege nothing (GitHub, 24 trials a row, before and after; runs 51451138755 and 51452218307, 51451142846 and 51452222359). T-842's army arena, twelve soldiers at the gatehouse mouth and four marksdwarves behind slits, raids and sieges at perils 2 and 4, in iron and in steel: 24,307 shots before, 24,337 after; 184 parties of 192 broken both times; the same soldiers and civilians dead; marksdwarves dead 75 and 77. T-600's ambushes against the owner's squad: 3,316 shots and 3,258, 189 dead and 180, of them by the squad's own missiles 15 and 9; all 144 won both times.
