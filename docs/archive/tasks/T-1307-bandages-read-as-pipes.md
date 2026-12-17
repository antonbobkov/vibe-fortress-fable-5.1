# T-1307 — Bandages on a stockpile read as grey pipes

**Closed:** 2026-12-17, in d070499b4.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 7, beside the iron bars) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

Beside the iron bars in Silverstair's hall (z26, zoom 3), the linen bandages read as grey pipes or hooks (`reports/audits/2026-12-16-playtest-21/iron-bars-as-coal.webp`). T-1285 gave the bars a metallic rim and left the bandages out of its pass.

## What to do

Mock-ups of the same stockpile at zoom 2 and 3, then a pick:

- **A.** A rolled bandage: a short pale roll with its loose end lying beside it.
- **B.** A folded strip of linen with a pale edge.
- **C.** Keep it.

## Spec

23 § Items, if the bandage's picture changes.

## Tests

Goldens with bandages, if a change is picked.

## Mock-ups

[`reports/designs/2026-12-17-look-fixes-4.html`](../../../reports/designs/2026-12-17-look-fixes-4.html) § 3: Silverstair's medical stockpile at zoom 1, 2 and 3.

- **A, a rolled bandage:** a fat roll on its side with a waved ribbon; at this pitch the roll's end hardly shows, so it reads as a spoon or a tadpole (a roll on its end read as a frying pan, a roll across the view as a flowerpot).
- **B, a folded strip:** a ribbon of linen folded in three layers, each short of the one under it, the folds' edges pale.
- **C, keep it:** leaves the finding.

## Decision

**B.** A bandage is folded linen lying on the floor: three layers, each a little short of the one under it, the folds' edges paler than the faces; no tube and no bend. Its material's colour as before. Spec: 23 § Graphical mode › Items. Golden: `iso/items-stockpile` gains a bandage and a stack of them in its showcase.

## Progress

Done on branch `t-look-4`: the decision built, its spec text written, a test that fails without it; screenshots before and after in `out/t-look-4-shots/` (not in git).
