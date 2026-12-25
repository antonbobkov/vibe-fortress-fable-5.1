# T-1578 — A siege that has broken in says that it finds no way in

**Closed:** 2026-12-24, in 85a1c36b9.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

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

## Decision

- **The cause was another.** The way was asked for again at each think, and the answer was wrong. Nobody can stand on the hearth, and the search for the nearest tile to it looked at the level below first: it found the cellar under the hearth, which is not beside the hearth, and so called the hearth out of reach. Any hall with a room dug under its hearth was "shut" to a raid standing in it. A raid now takes the first tile it can reach of the hearth's own and the eight beside it.
- The two asks named above are in as well: every party asks for its way again when a line gives, and a party does as it comes back from a fight.
- A party with a member in the hall is not shut out. Before a line has given, that holds only where the party's ground has a roofed zone on it, or a long passage before a shut gate would count as the hall and no raid there would ever turn on the yard (T-1563). A party stuck behind a broken gate therefore waits out its stay.
