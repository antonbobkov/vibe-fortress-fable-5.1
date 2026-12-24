# T-1538 — A tamed animal appears beside the kennel, though nobody brings its cage there

**Closed:** 2026-12-23, in 5b34f05a7.

**Source:** the trace of T-1530 ([archived](T-1530-carrier-never-goes-to-the-patient.md)), 2026-12-23 · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A caged animal is trained at a kennel while its cage stays where it is. When it is tame it appears on the tile beside the kennel, however far off the cage lies.

## What to do

A trainer fetches the cage to the kennel as any workshop's input is fetched, and the animal steps out there; or the trainer works at the cage. Take the one that fits the job steps as they are. Mind a cage that is built, forbidden, a trader's or behind the foe, and an older save with the training under way.

## Done when

No tamed animal moves without walking or being carried, with a test.

## Decision

2026-12-23, t-fix-stair-kennel: the trainer works at the cage; the kennel must stand, as before. A player tames from a built cage's panel, whose item is no workshop input and cannot be fetched without taking the cage apart, and the panel already said "tames it at the cage". So the job's work tile is beside the cage, and the animal steps out there.

- A cage that is moved has its job made again where it is, and so has a job of an older save, worked at the kennel.
- A loose cage that is forbidden, carried or in the depot waits. A cage behind the foe is held back as any job beside a foe is (11).
- A trader's caged animal could be tamed for nothing: refused now, and an order is dropped when the cage is sold or the creature freed.
- Test: `test/unit/animals/t1538-tamed-at-the-cage.test.ts`.
