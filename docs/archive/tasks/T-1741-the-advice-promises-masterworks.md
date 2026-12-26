# T-1741 — "Raises it: engrave 93 tiles (+up to 375)" gave 21

**Closed:** 2026-12-26.

**Source:** [play-test 51](../../../reports/audits/2026-12-26-playtest-51.md), finding 4 · **Kind:** misleading advice · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The Thane wished for a finer hearth hall three times in two years. The panel said each time what would raise it, and I did as it said:

| When | The line | What I did | What it gave |
|---|---|---|---|
| Spring 2, Y8 | "Fine at 150: 5 to go … engrave 3 tiles (+up to 15)" | engraved 4 | 1. The wish failed. |
| Autumn 7, Y8 | "4 to go … 28 more tiles count" | dragged the zone from 12 tiles to 73 | 129, at once |
| Autumn 7, Y8 | "smooth 93 tiles (+186)" | smoothed 135 | 186, as it said, in nine hours |
| Autumn 10, Y8 | "engrave 93 tiles (+up to 375)" | engraved 132 | 21 |

The best step was free, took two seconds, and stood last. Until I read the line for the third time I did not see that it asks for a larger zone.

Saves `c14-sp2y8`, `c18-au7y8`.

## Cause

`roomRaiseLines` in `src/ui/panels/zones.ts:1139-1160` shows the first step that applies, in a fixed order: engrave, smooth, size, furniture. `engraveMax` counts a masterwork on every tile (`src/systems/buildings/rooms.ts:278-291`). The hall's engravers are whoever is idle.

"{n} more tiles count" (`ui.zone.raise.size`) does not say what to do.

## What to do

- Reckon the engraving by the best engraver the hall has, or by a plain one, and say "about".
- Put first the step that gives most, or that closes the gap to the next tier. A zone that is too small comes before engraving.
- Say "make the zone larger: 28 more tiles would count [e]".

## Done when

In save `c14-sp2y8` the first line is the one about the zone, and the number beside an engraving is within a factor of two of what a hall of plain engravers gets.

## Decision

- The panel shows two steps, "Raises it: …" and "Or: …", the best first. The Thane's line keeps to one.
- Engraving is reckoned over every dwarf who may be sent to it, not by the best one: whoever is free goes. In save `c14` the three tiles are now worth "about +1", which is what four gave.
- A larger zone gives its number too. It is what the nearest floor brings up to the size that counts, so for the hearth hall it says 87 where the play-test, with 61 tiles, got 129: rather too little than too much.
- Where the zone fills its room the line is "dig it wider", not "make the zone larger".
