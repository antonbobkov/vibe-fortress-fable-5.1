# T-1578 — A siege that has broken in says that it finds no way in

**Source:** [play-test 37](../../reports/audits/2026-12-24-playtest-37.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Wolfgate, siege of Autumn 11, Year 2. The ram broke the east wall at 3:00 on day 14. The siege came in, and by 22:00 four soldiers were dead. At 23:00, with 37 goblins inside the hall, the line came: "The goblins find no way in. Their ram finds nothing it can break. … They turn on what stands outside." The Threats panel said the same. At least five more dwarves were killed by the next noon.

## Why

`goalUnreachable` was true before the ram broke through and was never asked again: the party went from loitering to fighting, and the flag stayed. When the fight ended, `wreckParty` (`src/systems/threats/wreck.ts`) read the old answer.

## What to do

Ask for the way again when a breaker opens one, and when a party comes back from a fight, before it may count as shut out. A party with a member indoors is never shut out.

## How to reproduce

Load `out/t-playtest-37-saves/B20-rambroke.deepholm` and let it run 20 hours. The rock at the gate of that save was set by the debug hook; the wall that the ram broke was built in play.

## Done when

A test with a wall broken by a ram has no `RaidShutOut` after it.
