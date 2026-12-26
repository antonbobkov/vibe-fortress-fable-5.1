# T-1763 — In the pictures the cavern's lakes are black holes

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 3 · **Kind:** fault · **Severity:** medium: a third of the first wonder of the game is missing · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Cavern one opens, and the whole wood lies there at one stroke. In graphics it has large black holes with sharp edges. The ASCII view and the small map draw them blue: they are lakes. Look says "Open space". I found out from Kolfinna Amberborn, who said that there was a lake.

![The same cavern in graphics and in ASCII](../../../reports/audits/2026-12-26-playtest-53/6-black-lakes-and-blue.webp)

## Cause

A lake's water lies in its bed, one level under the cavern floor (T-1456), and the floor lies one level under the band. `discoverCavern()` (`src/systems/terrain/api.ts:677`) floods the band only, and then reveals one tile round it. So the air over the water (z17) is seen and the water (z16) is not. Counted at the breach in hall B: 627 tiles of water unseen under seen air, none seen. In hall A, cavern two: 342 unseen, 25 seen, those that a dig had passed.

`isSeeThrough()` (`src/render/iso/cut.ts:88`) then finds an undiscovered tile under the air and draws nothing. The ASCII view draws the fluid without asking.

## What to do (own pick)

Reveal every bed under air that the breach reveals. Do the same once on load for caverns already breached, so old saves are mended. Look on such a tile should say the lake: "A cavern lake, 7 deep, one level down".

## How to reproduce

`W01-hollow` in `out/t-playtest-53-saves/`, z17, near (70,46); then the ASCII view.

## Done when

On that save, loaded, the lakes are blue in graphics. A test: after a breach no water lies undiscovered under discovered air of that cavern.

## Decision

As proposed, and pools of magma as well. On the load of an older save each hall of a breached cavern of which a tile was seen is seen whole, with its lakes, once. On `W01-hollow` 677 tiles of water are seen under seen air and none is hidden. Look: "Open space · a cavern lake, 7 deep, 1 level down".
