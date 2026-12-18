# T-1370 — A depot across the brook is placed with no word that no dwarf can reach it; its panel blames the trees

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 1) · **Severity:** major (a lost caravan, and no way to see why) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`, Elderfen, the start cursor's pick) is a forest with a brook one tile wide. The wagon lands south of the brook, and caravans come from the north edge.

- A depot south of the brook was refused with a warning: "Trade depot placed where caravans from the north edge cannot reach it". That was fair, and it helped.
- So I put the depot north of the brook (47,43, z28). It was placed with no warning, though no dwarf could reach that bank. The brook is deep and nothing crosses it.
- The depot's panel said "Waiting for 4 trees on its site to be felled". The Jobs panel said "Chop x4 · no path", and the fishing zone said "no dwarf can reach it".
- The Hillfolk caravan came on Summer 9, found no depot and left, and the Hillfolk's standing fell by 2.

What fixed it was a one-tile Floor (a bridge) over the brook at (50,51), plus felling the tree on the far bank that stood in the way. Nothing in the game suggests that a floor across water is a bridge. The tutorial, the depot warning and the Jobs panel's "blocked by water" never say so.

The placement check tests the caravan's side (`ui.depot.placed_unreachable`) but not the fortress's side. The building panel names the first missing step (the trees), not the step that blocks it (the path).

## What to do

- At placement, warn the same way when no citizen can reach the site: "Trade depot placed where no dwarf can reach it: build a floor across the water as a bridge, or dig a way."
- In the depot's (and any building's) panel, when the jobs it waits on are all "no path", say that ("Waiting for 4 trees to be felled: no dwarf can reach them") rather than only the trees.
- Name the bridge where "blocked by water" appears: the Jobs panel's no-path help could end "A Floor [b c] over water is a bridge."
- Maybe: the start cursor could prefer a site whose wagon and caravan edge are on the same side of any water. Or it could warn in the site summary: "A brook crosses the site: caravans come from the north."

## Spec

- `docs/02-systems/20-trade-and-caravans.md` (§ Depot placement and reachability).
- `docs/04-implementation/ui-screens/panels.md` (§ Buildings: waiting lines; § Jobs: no path help).
- `docs/02-systems/03-terrain-and-mining.md` and `14-buildings-and-rooms.md` (floors over open space).

## Tests

- A UI test: placing a depot on a bank no citizen can reach shows the warning; a reachable bank does not.
- A UI test: a building whose site-clearing jobs are all `no_path` says so in its panel.
