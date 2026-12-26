# T-1717 — A troll that turned to stone in our yard is at home in its lair

**Closed:** 2026-12-26.

**Source:** [play-test 49](../../../reports/audits/2026-12-26-playtest-49.md), finding 1 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Summer 4, Year 3: "The sun is up, and the dawn troll is a stone one. It is in the way." The statue stood in the yard for the rest of the game.

The next line named its lair. The send screen said "In it: a dawn troll" and "If it dies there, it never comes here". In Spring, Year 4 I sent ten dwarves, and they killed the same troll again, in its bed: "The troll fell to Gunnar Stonebrook." They brought its heartstone home, worth 400.

At the same time the Threats panel said "Great beasts: none for a while. The last fell in Summer, Y3."

## Cause

`src/systems/sorties/index.ts`, `tracks()`: `slain = event['outcome'] === 'slain'`. A troll that the sun catches leaves with the outcome `'dawn'` (`threats/beasts.ts`, near line 622), so the lair is treated as one whose beast walked home. `legend/moments.ts` counts both outcomes as a death.

## How to reproduce

`b04-su4-stone` in `out/t-playtest-49-saves/`: open `[r]` and choose the dawn troll's lair.

## What to do

Count `'dawn'` as slain in `tracks()`. The lair then stands open, as after any other beast that died here, and what it stole can still be fetched.

## Done when

After a dawn troll turns to stone, its lair reads as empty, and a test holds it.

## Decision

As proposed. A save made after a troll turned to stone keeps its lair as it was written then.
