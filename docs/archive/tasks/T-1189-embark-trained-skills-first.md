# T-1189 — On the embark screen, a dwarf's trained skills sit at the top of the skill list, apart from the untrained ones

**Closed:** 2026-12-13, in 86bc10f4.

**Source:** the owner's feedback of 2026-12-14 · **Size:** S · **Needs:** — · **Status:** open

## Why

The owner (2026-12-14): "embark screen - show selected skills on top / separated from untrained skills". The Dwarves tab lists every skill offered at embark A to Z (`04-implementation/ui-screens/embark.md`), so the few skills a dwarf has points in are scattered through a long list and hard to review.

## What to do

List the selected dwarf's skills with points first (highest first, then A to Z), then a rule or blank line, then the untrained skills A to Z. The selection stays on the skill it was on when its points change (a skill given its first point moves up into the trained group; keep the cursor on it). The skill find (`/`) keeps working over both groups. Both ASCII and graphics mode; 80 columns and the large-text grid. Update `ui-screens/embark.md` and the wireframe; golden for the Dwarves tab.

## Spec

`04-implementation/ui-screens/embark.md` (Dwarves tab, skill list).

## Progress

- Built: the Dwarves tab lists the dwarf's trained skills (highest first, ties A to Z), a rule "Untrained", then the rest A to Z; the cursor follows its skill when a point moves it between groups, when the dwarf changes and on the wheel; a click on a skill's [-] or [+] puts the cursor on that skill and follows it (so a clicked skill that moves into the trained group stays in view); `/` find filters both groups. ASCII and graphics (the rule is a frame mark); 80 columns and the large-text grid. Spec: `ui-screens/embark.md` (wireframe and the ordering paragraph), `24-ui-and-input.md`.
- Test: `test/unit/ui/t1189-embark-trained-first.test.ts`. Goldens re-recorded: `render/m8-screens` (embark_dwarves), `iso/gui-embark`. Pictures: `out/t-owner-ui-shots/before-embark-*.png`, `after-embark-*.png`.
- Gates: lint, typecheck, docs, strings, interface and content checks clean; CI run 49235654179 green, e2e 59 passed. Done.
