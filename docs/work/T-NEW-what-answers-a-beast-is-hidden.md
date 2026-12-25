# T-NEW — What answers a great beast is told only in the bestiary, and nothing points there

**Source:** [play-test 38](../../reports/audits/2026-12-24-playtest-38.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A dawn troll came by itself to Boarvault in Year 4. While it was coming, Threats said what it breaks and that it "leaves after 3 nights, or turns to stone at sunrise". That is half the answer. The other half, "keep it in a fight until sunrise and it is a statue. With nobody to fight it digs itself in before then", stands only in the bestiary, [n] [3], from the first warning on. No line and no panel points there. I found it because I had been told to look.

It is the same with the others: that the roc goes under no roof and that crossbows reach it, that fire does the wyrm twice the harm, that the root is sent home by so many logs. The hound is the exception: its lines in the log say all that is needed.

Once a beast is on the map, Threats says less than before: "Active: dawn troll, coming. It leaves after 2 more nights." The lines on what it takes and on the sunrise are gone. That is the hour in which the player asks.

In code: the lines are `ui.threats.beast_ways.<id>`, and `beastWaysText` is used by `src/ui/panels/bestiary.ts` alone. `beastHereLines` in `src/ui/beast-lines.ts` gives only when it goes.

## What to do

- Threats shows the beast's *takes* line and its *ways* line, while it is coming and while it is here.
- The warning's line in the log ends with a pointer: "[n] [3] tells what answers it."

## How to reproduce

Load `out/t-playtest-38-saves/N1-trollwarned.deepholm` (coming) or `N3-troll-here.deepholm` (here), outside the repository, and press [t].

## Done when

A player who reads only the log and Threats learns what to do about each beast before it is here, and can read it again while it is.
