# T-1558 — A dwarf goes back to the same empty corner for a talk, again and again, until something else is pressing

**Closed:** 2026-12-24, in f36f6f6ae.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Summer 5, Year 2, under a Hearth alert with a raid at the gate: Runa, a soldier, stood "Talking" alone in a corner of the hall's tomb for about a day, while everybody else was at the post or in the shelter. Her social need reached 100, rest 89, thirst 62, and her mood fell to 15, Miserable. She missed the raid.

## Why

`socialTile` in `src/systems/dwarves/activities.ts` gives the nearest social place to the dwarf, and in an open-plan hall that is the very tile it stands on. After `SOCIAL_WAIT_TICKS` with nobody near, the plan is cancelled and the want chooses again, from the same place, so the nearest is that same corner. The need never eases and no retry is set.

## What to do

A wait that ends with no partner sets the want's retry for some hours, as a need that finds nothing does. Better still, the next choice prefers a social place where somebody stands. It changes world hashes.

## How to reproduce

A dwarf with a social want in a side room that counts as a social place, the others at work out of its reach of two tiles: it stays there.

## Done when

After one vain wait the dwarf works, or walks to where the others are.

## Decision

- Both halves of the proposal. A social errand that nobody joined is followed by none for `LEISURE_RETRY_TICKS` (12 hours, the hall errand's own pause); a talk in passing or a hall errand may still find the dwarf.
- An errand goes to the nearest social place within a talk's reach of a dwarf that is awake and not walking, before the nearest empty one.
- For a later sweep to watch: talks a season, the social need and the mood of small halls (the errands are fewer and longer).
