# T-1392 — A bridge floor whose far end is a tree goes nowhere, and nothing names the tree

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
