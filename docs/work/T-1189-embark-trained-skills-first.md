# T-1189 — On the embark screen, a dwarf's trained skills sit at the top of the skill list, apart from the untrained ones

**Source:** the owner's feedback of 2026-12-14 · **Size:** S · **Needs:** — · **Status:** open

## Why

The owner (2026-12-14): "embark screen - show selected skills on top / separated from untrained skills". The Dwarves tab lists every skill offered at embark A to Z (`04-implementation/ui-screens/embark.md`), so the few skills a dwarf has points in are scattered through a long list and hard to review.

## What to do

List the selected dwarf's skills with points first (highest first, then A to Z), then a rule or blank line, then the untrained skills A to Z. The selection stays on the skill it was on when its points change (a skill given its first point moves up into the trained group; keep the cursor on it). The skill find (`/`) keeps working over both groups. Both ASCII and graphics mode; 80 columns and the large-text grid. Update `ui-screens/embark.md` and the wireframe; golden for the Dwarves tab.

## Spec

`04-implementation/ui-screens/embark.md` (Dwarves tab, skill list).
