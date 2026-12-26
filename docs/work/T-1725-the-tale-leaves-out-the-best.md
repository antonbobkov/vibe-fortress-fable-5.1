# T-1725 — The tale leaves out the two dragged off, and the film ends before the cage is opened

**Source:** [play-test 49](../../reports/audits/2026-12-26-playtest-49.md), finding 5 · **Kind:** idea · **Severity:** medium: it is the best part of the new things · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

1. **Gall's Knuckle, Summer, Year 4.** In the film two of ours are "bound and dragged off". The fight turns, the last goblin falls, and they are free. The written tale says nothing of it.
2. **The rescue at Cinder's Elbow, Autumn, Year 5.** Two who had sat 18 days in a cage were let out. The line "The cage was opened, and Hrolf Marblebrook and Skarde Marbleborn came out" stands in the tale, but the film is over by then. The caption at its end is still "Then no warrior was left standing."
3. "Out of the cage came a human." Three strangers came home with them: two merchants, and a dwarf who asked to stay.
4. **Captions stand too long.** "A wight rose, with its hand out for what was its own" stood under all five mounds, half the film. In the old hall "Three blind stalkers lay asleep" was still there when all three were dead.
5. In the longest film the dusk comes piece by piece within one second, with a hard-edged dark shape across the grass.

## Cause

- 1: `src/systems/sorties/tale.ts` tells only of those whose fate at the end is `'taken'`. The moments `taken` and `freed` are kept (`tale-show.ts` reads them).
- 2: the lines of the end are told at `last`, the final tick.
- 4: `lineAt()` in `src/ui/sorties/tale-words.ts` gives the last line that has happened, however long ago.
- 5: not looked for.

## What to do

- A line for one who was dragged off and got free, high enough in weight that it is always told.
- When a cage was opened, a last moment of two or three seconds: the picture goes to the cage, with the line under it.
- A caption goes away after about five seconds of watching. In the list beside the picture the line stays marked.

## Done when

The film of a rescue ends at the open cage.
