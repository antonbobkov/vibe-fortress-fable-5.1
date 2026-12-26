# T-1733 — "The restless dead rise", every night of every autumn

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 7 · **Kind:** fault of rhythm · **Severity:** low to medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On an old battlefield "The restless dead rise." comes as an alert at 20:00, and "A restless dead has fallen to dust. x2" in the morning, on all 28 days of autumn. 56 lines a year, about dead who stand on the plain, never come near and harm nobody who stays away. By the third evening I no longer read them, and in the third autumn the ambush and the thief stood among them.

The first night is lovely: "The first night of autumn, and Frode Silverbrow does not rise."

## Cause

`RestlessRose` is announced for each night (`src/systems/threats/risings.ts` near line 161, `src/systems/threats/index.ts` near line 463). T-1699 thinned the other alerts of every midnight, not this one.

## What to do

- The alert on the first night of an autumn, with how many and where: "Five restless dead are up on the plain to the north. They go no farther than seven tiles from where they rose."
- After that only when one of them has a dwarf in reach.
- Falling to dust: no line, unless a dwarf was fighting it.

## Done when

An autumn on an old battlefield in which nobody goes near has at most three lines of them.

## Decision

- The first night of an autumn: "Five restless dead are up on the old battlefield, to the north. They go no farther than 7 tiles from where they rose, and fall at dawn. So it will be every night until winter." The last sentence is new: the other nights are silent, and the player should know that they come.
- After that one alert a night at most, as one of them takes a dwarf within its reach for its quarry (`RestlessNear`): "A restless dead has Vera Runeshield in reach, at (30,6,z32)."
- Dust: a line only for one that traded a blow with one of ours in the last six hours.
- The events are the same as before, and no draw or state of the simulation changed. The other dead who rise (the drowned) keep their lines.
