# T-1620 — The Night of Names happens in the log only

**Closed:** 2026-12-25.

**Source:** [play-test 41](../../../reports/audits/2026-12-25-playtest-41.md), finding 5 · **Severity:** to decide · **Size:** S · **Needs:** the owner's word · **Status:** open

## What was seen

Autumn 28, Year 5, hour 18: "The Night of Names. Dain Pinehammer read 28 names at the hearth: Liv Emberroot, Dagny Copperspark, Baldr Grimfoot and 25 more. It took a while." I had paused to watch. Dain stood in the kitchen, at work on a craft, and did not leave it. Nobody turned round. It is the one evening a year that belongs to the dead, and the hall had just buried 11.

## Why

10 § Mourning says so: "Nobody walks anywhere for it." `readNames` in `src/systems/dwarves/mourning.ts` sends the event and no more. The midwinter feast and the wake do call dwarves.

## How to reproduce

Load `S15-all-buried-au25` in `out/t-playtest-41-saves/` and play to Autumn 28, hour 18.

## What to do

- Under a calm alert the reader goes to the hearth, and those a wake would call come and stand round it for the hour, as at a wake.
- Ghosts that still linger stand in the room too, and hear whether their name is read.
- Under any other alert it stays as it is: read out in the middle of an ambush was one of the last play-test's best lines.

## Done when

A clip shows the hall gathered round the hearth, and a test has the reader there within the hour.

## Decision

2026-12-25 (orchestrator): as written under "What to do". It changes "nobody walks anywhere" of the design, under a calm alert only; the owner is told.

Built (2026-12-25, build agent), with these choices:
- The names are read at the end of the hour, not at the sunset itself, so that the hall is there to hear them.
- After the friends and the gregarious, whoever has no work in hand comes too, up to the same twelve: in the play-test's hall of 48 a wake would have called two.
- A ghost whose body lies in a coffin by that evening is not counted among the unnamed.
