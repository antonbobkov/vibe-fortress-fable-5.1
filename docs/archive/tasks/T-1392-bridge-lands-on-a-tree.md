# T-1392 — A bridge floor whose far end is a tree goes nowhere, and nothing names the tree

**Closed:** 2026-12-22, in 5ac2b14a3.

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 4); play-test 27 hit it too (T-1370's Why) · **Severity:** minor (eight days of a blocked depot; a player may think the bridge is broken) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (`deep-327-1`). Following T-1370's new lines ("build a floor across the water as a bridge"; the Jobs panel's "A Floor over water is a bridge: [b] Constructions."), I put a one-tile Floor over the brook at (50,51,27). It was built by about Summer 12. Every job north of the brook stayed "no path" until Summer 20. The cause was the willow at (50,50), the bridge's landing on the far bank. A tree is not walkable, so the floor led onto a trunk. Nothing said so:

- The depot panel kept "Waiting for 2 trees on its site to be felled: no dwarf can reach them".
- The Jobs panel kept "no path".
- The chop designation I gave the willow was itself unreachable from the south until I designated it from the bridge side. A dwarf on the bridge can fell it.

Play-test 27 needed the same fix ("plus felling the tree on the far bank that stood in the way"). T-1370 added the bridge hint but not this half.

## What to do

- When a Floor is placed over water, check both ends. If the far landing tile (the next tile along the line from the near bank) is a tree, shrub-wall, wall or water, say so at placement: "The floor ends at a willow on the far bank: fell it [d] [t] to cross."
- In the Jobs panel's no-path help: when the blocked jobs lie past a bridge floor whose landing is a tree, name it: "The bridge at (50,51) lands on a tree: fell it."
- A tree beside a built floor over water can be felled from the floor (check this is already so; it was in this play).

## Spec

- `docs/02-systems/24-ui-and-input.md` (§ Build: placement lines; § Jobs panel, the no-path help).
- `docs/02-systems/07-construction.md` or wherever Floor-over-water as a bridge is specced (T-1370's addition).

## Tests

- A UI test: placing a Floor over water whose far landing is a tree gives the line naming the tree; with open ground beyond it gives none.

## Decision

- **Only a tree is named.** A wall or rock at the landing is a cliff or a channel's own side, and "dig it" is not always right there (a built wall is removed, not dug); water beyond the floor is a span still being placed tile by tile, which would nag at every click. The existing no-path help ("blocked by water, a locked door or undug rock") covers those. A shrub is walked through, so it is not a landing that blocks.
- **Which tree is the landing.** A grown tree beside a floor of the span over open space, on its level, with a way onto the span straight across from it: the near bank (ground, a ramp or stair), another floor of the span, or a construction planned on open space. So a one-tile floor, a dragged span and a span placed one tile at a time all find it, and a tree beside a floor on the ground does not.
- **The placement line** leads the status row and is kept as an alert in the log focused on the tree (as T-1370's depot lines are), so the player can go to it; the tree is named by its wood ("willow").
- **The Jobs panel** names a built bridge (a floor over open space, or over a tile of water such as a brook's bed) whose landing is a tree when the job's place walks to the tree's other side and not to the bridge (22's walker labels). The bridges are found by a scan of the map, kept until the connectivity revision changes, and only for the selected job's long line.

## Progress

- Done: `src/ui/bridge-landing.ts`, the placement line (`FortressScreen.place`, `placeMany`), the Jobs help (`jobBlockText`), spec 14 (A span of floor), `fortress-screen.md` § Build tool, `panels.md` § Jobs; test `test/unit/ui/t1392-bridge-lands-on-tree.test.ts`.
- CI 51061987015 green (e2e: 64 passed). Local gates green after merging origin/master (Vitest 5): static checks, test/unit/ui, test/unit/render, test/golden (world hashes and render goldens unchanged, so no sweep). Screenshots: out/t-pt28-minor-shots/.
