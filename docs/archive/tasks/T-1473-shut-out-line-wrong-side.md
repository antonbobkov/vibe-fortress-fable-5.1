# T-1473 — "Every dwarf is outside the locked gate" while every dwarf is inside: a courtyard gate is judged by the hearth's x and y alone

**Closed:** 2026-12-23, in 81c42b4f6.

**Source:** play-test 31 (`reports/audits/2026-12-23-playtest-31.md`, finding 1) · **Severity:** major — in a siege, a danger line tells the player to open the only gate, and the player who obeys lets the siege in · **Size:** M · **Needs:** a decision (which rule finds a door's inner side) · **Status:** open

## Why

Pinegate (`deep-5225-1` (25,19), Goldendown, cold steppe), glyph and graphics modes, 1920 × 1080. The hall is dug at z29 (hearth at (54,44,29)). On the surface a walled courtyard x43..46, y37..45 (z33) holds the stair down to the hall at (45,43); its one door, Door #1 at (46,41,33), is in the east wall and set to Lock on alert. So the hall's side of the door is the courtyard, to the west, and the hearth lies a level-and-a-half below and to the east.

On Day 21 of Summer, Year 1, with a Gloam siege coming and all seven dwarves in the hall at z28–29, I raised the alert to Hearth. The door locked at once (no one was outside), and the same tick the log said, as a danger line that pauses the game:

> !! Every dwarf is outside the locked gate (Door #1). Set the alert back to Calm [m] [1] to open it.

Every dwarf was inside. The siege came, raised two ladders against that courtyard wall and set its catapult on that door. Had I done as the line said, the gate would have stood open to 27 Gloam.

Why: 14 § Doors and hatches makes "a door's inner side the tile beside it toward the hearth", and `innerTiles` / `inwardSign` (`src/systems/buildings/build.ts`) read "toward" as the side whose x (or y) is nearer the hearth's x (or y), on the door's own level. The hearth's x (54) is east of the door's (46), so the east tile (47,41,33), out on the open hillside, is taken for the inside; with the door locked no dwarf is in that walker region, so the fortress is "shut out". The same rule decides who holds a Lock-on-alert door open (`civilianOutsideDoor`): here a dwarf really outside on the hillside (x ≥ 47) would not hold it, and one in the courtyard would.

Any gate whose hall is reached by a stair on the far side of the gate from the hearth's column trips it: a walled courtyard, a gatehouse over a shaft, a door at the top of a ramp that turns back.

## What to do

Decide how a door finds its inner side when the hearth is not on its level:

- **A. By the walker regions.** With the door locked (the labels as the lock leaves them), the inner side is the side whose region holds the hearth's tile; when both or neither do, fall back to today's rule. Pro: right for any layout; the labels are already there at the judgement (they are what `noteShutOut` reads). Con: `civilianOutsideDoor` runs before the lock, when the two sides are still one region, so it needs the same answer kept from the last lock or worked out with the door counted shut (a region query that treats one tile as a wall).
- **B. By the path.** The side from which a walk to the hearth does not pass the door. Pro: exact. Con: a path per door per alert.
- **C. Level only.** Keep the x/y rule only when the hearth is on the door's level; otherwise use the `outdoor` rule (the indoor side, or no judgement when both sides are outdoors, as in this courtyard). Pro: one line. Con: the courtyard gate is then never judged, so the line never comes for it, right or wrong.

My pick: **A**, with C's fallback when the regions do not decide.

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` (§ Doors and hatches: `lock_on_alert`, "a door's inner side is the tile beside it toward the hearth").
- `docs/02-systems/19-defense-and-traps.md` (§ Hearth alert retreat: who holds the door).

## Tests

- A world test: a walled courtyard on the surface with a stair down to a hall whose hearth lies past the door's far side; all dwarves in the hall; Hearth alert: the door locks and no `FortressShutOut` comes.
- The same with one dwarf out on the hillside: the door waits for him, and once he is shut out the line comes.

## Decision

- **A, done by the walker graph, with C's fallback** (decided without asking, as the owner wants). A door's inner side is the side the hearth reaches with the alert's doors shut, on any level, not the side toward the hearth's x and y.
  - **Hold-open** (`civilianOutsideDoor`, before the lock, when both sides are still one region): one breadth-first search over the walker graph (`pathing.searchEdges('walker')`, the labels' graph) from the walkable tiles beside the hearth, never stepping onto a built `lock_on_alert` door, in layers (`src/systems/buildings/gate-sides.ts`). At a layer's end a door with exactly one of its two passage tiles reached has that one for its inner side; its other tile begins the next layer. So an airlock's inner door has the hall's side and its outer door the vestibule's, as before. A fortress dwarf (not tame) holds the door when it is not in the door's inner layer or an earlier one and stands in the doorway or in the walker region of the door's outer tile as the labels stand, on any level (the old rule counted only the door's own level). One search a tick serves every door (kept for the tick and the same doors and hearth; derived, never saved, so a load searches afresh and the result does not depend on when the game was saved). The search stops at `GATE_SEARCH_LIMIT` = 65536 tiles (new 14 constant).
  - **Shut-out line** (`noteShutOut`, after the lock, when the labels already part the sides): the same layering done on the walker regions, which is cheap enough for every door tick of an alert: rounds from the hearth's region; a door with exactly one side in a region reached so far has that side's region for its inner side, and the other side's region is reached next round.
  - **Fallback** (no hearth, a way round the door, the search's limit, a door not in a straight corridor): today's rule, but the x/y rule only when the hearth is on the door's level (option C); otherwise the indoor side, or the `outdoor`-neighbour rule for hold-open. A courtyard gate falling back is then not judged at all, never judged wrongly.
- One consequence, kept: with two gates both open, a dwarf outside either holds both until it is in or the grace ends (both outer tiles share the surface's region). Before, each door held only for dwarves beyond its own line on its level. Recorded as a trade-off, not a T-NEW.
- Not done: the play-test's saves were gone with its worktree, so the fix is checked by a unit test built like Pinegate's layout (`test/unit/buildings/t1473-courtyard-gate-sides.test.ts`), not on the save.

## Progress

- 2026-12-23, branch `t-shut-out-1223`: fixed in a74d4b9ef (`src/systems/buildings/gate-sides.ts`, `build.ts`), test `test/unit/buildings/t1473-courtyard-gate-sides.test.ts` (five cases, each fails without the fix), spec 14 § Doors and hatches and 19 § Hearth alert retreat. Goldens and world hashes unchanged. ci.yml 51317168251 green (e2e 64 passed). Paired sweep 51317238139 against base 51274741427: **pass**, deaths −22.75 (−1.78 noises, a gain: the courtyard-style gates of the three-year script now wait for every dwarf outside and lock on those in their yards), living +27.5 (+0.76), rises 14 against falls 33. Left for the orchestrator: merge and close.
