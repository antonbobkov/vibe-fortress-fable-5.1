# T-1692 — A tale can no longer be watched once the rules of fighting change

**Closed:** 2026-12-25, in 0b34ddd61.

**Source:** the clips of 2026-12-25, made from play-test 46's saves · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Of play-test 46's raids most cannot be watched on the next day's build: fought again they come to another digest, and the screen says that the fight cannot be shown (27 § The tale, The fight again). The rules of fighting change every few days, so a player's tales go blind one after the other, those kept with `KeepTale` too.

## What to do

Keep what was seen, not only what it was fought from: a packed film beside the record (who stands where, what he does, blows, falls, what lies there), written when the fight is sealed, enough for the viewer to show it without fighting. Measure its size over the raids of play-test 46 first; aim at 60 KB a tale or less, packed, and write it for the tales that are kept. Where a record without a film no longer comes to its digest, the screen stays as it is.

## Done when

A tale kept in a save is shown the same after `POCKET` constants are changed under it, and the save grows by no more than the aim.

## Decision

- **A film of everything, not of every few ticks.** Positions and states kept every few ticks would lose blows, shots and the log, and need a second viewer. Only the changes are kept, of all components but the parts of a step no screen shows, so the viewer, its panels, captions and sounds are the ones there were, on a small map where nothing is fought (`FilmStage`).
- **What a dwarf is, can and needs** is filmed every tenth tick: it hardly moves in a fight, and was the longest to compare.
- **The record stays beside the film**: names, squads and the dressing of the place come from it, and it is what a film that cannot be read falls back on.
- **Measured** over the 16 raids of play-test 46 and ten fights at old halls, barrows, lairs, camps, steadings and a grove: 7 to 34 KB each in the save, against an aim of 60. A small hall's save with 36 tales, the most it can hold, is 1,001 KB with films, 263 KB with records alone and 179 KB with no tales.
- A tale from before this has no film, and still goes blind when the rules change.
