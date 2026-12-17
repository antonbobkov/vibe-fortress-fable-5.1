# T-1325 — Ground a level down looks like the level in view, and clicks there say "Open space"

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 3) · **Size:** M · **Needs:** — · **Status:** open

## Why

At Coldpool the wagon stands at z31. The meadow to its west and south is z30, one level down (`reports/audits/2026-12-17-playtest-23/arrival.webp`, the left half). From z31 it draws at the same brightness as the z31 ground, with the same grass and trees. Only a dark-green stepped band between them hints at an edge, and it reads as a hedge, not a drop.

As a new player I tried to put my first stockpile there. The status said "Stockpile: none of the 1 tiles qualify (floor that no other zone holds)", and the hover line said "Open space" (`stockpile-open-space.webp`). It took about 4 minutes and five tries (three stray one- and two-tile stockpiles) before I found a spot on z31. Chop trees from z31 then skipped the meadow's trees ("2 designated, 22 skipped (15 floor…)"). Gather did the same. I learned the meadow was a level down only from the z number in the Look panel.

Higher ground has the opposite problem, a murky veil (T-1279). Lower ground needs the counterpart: a quiet sign that it is below.

## What to do

Mock-ups first (the owner picks; `reports/designs/`). Options to show:

- **A.** Ground one level down is drawn a step darker (about 0.85) than the level in view, two levels down darker again. This is the cut view's rule for levels below, applied to open sky.
- **B.** A light rim on the upper edge where the level in view drops to the one below (a cliff lip), plus A's shade.
- **C.** Hovering open space over lower ground says "Open space (ground at z30, [<] goes down)", and the zone and designate tools say "on z30: press [<]" when every tile in the box is open space over ground one level down. This is a text-only fallback; it can also go with A or B.

## Spec

- `docs/02-systems/23-rendering.md` (graphics, levels below the view).
- `docs/01-architecture/graphical-mode.md` (the cut and the levels below).
- `docs/04-implementation/ui-screens/fortress-screen.md` (the hover line) for C.

## Tests

- A picture golden: a two-level meadow seen from the upper level, with the lower ground shaded (A/B).
- A UI test for C's hover and tool lines.
