# T-1199 — Stones dug from a hall lie on its floor as hollow black outlines

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 6) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

A stone is drawn in its material's colour (23 § Graphical mode › Items), and the floor of a freshly dug hall is the same rock. On it the stone's fill vanishes into the floor and only its dark outline is left: a scatter of empty rings, which read as holes, marks or a designation rather than as loose rock to haul.

- The new fortress's first hall (`pt11-a` in the browser, level 24, a sandy soil floor), by night: `out/t-playtest-11-shots/p05-night-halls-z3.png`, crop `k-stones-crop.png` at 2× of `p07-d14-halls-z3.png`. In the scripted fortress's hearth hall (`y04-d50-hearth-z3-night-frames/020.png`) the stones are grey on a warm-lit floor and read; it is the unlit hall of the same rock that loses them.

Every new hall looks like this until the stones are hauled, which in a young fortress is weeks.

## What to do

Mock-ups first (the first hall above at zooms 2 and 3, by day and night), then the owner or the orchestrator picks:

- **A.** A stone (and a boulder-like item) on a floor of its own material is drawn a lighting step lighter, so it stands up from the floor as a lit lump.
- **B.** Every loose item on a floor gets a small soft contact shadow under it, as creatures got in T-1182, which separates it from any floor.
- **C.** Keep it: the outline is enough, and hauled halls do not show it.

Glyph mode unchanged.

## Spec

23 § Graphical mode › Items.

## Tests

Unit (`test/unit/render/iso/`): a stone on a floor of its own material draws as chosen; graphics goldens with stones on rock floors move, glyph goldens and world hashes do not.
