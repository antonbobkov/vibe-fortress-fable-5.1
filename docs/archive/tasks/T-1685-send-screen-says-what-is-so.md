# T-1685 — The send screen says five things that are not so

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 9 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen, and what to do

1. **An empty camp.** Thorn's Spite and Wind's Rib after they were taken: "Goblin camp, scouted 108 days ago", 48 of 48 won, and the warnings of a raid in return as if goblins were there. That nobody lives there is not said. I sent ten for nothing. Say "Nobody is there now. Goblins may come back from autumn.", and do not show odds.
2. **Emptied, and still "Holds their weapons and a wand".** Name what is left.
3. **"Empty cages: none. Cows will stay there"**, beside "Likely home: salt, cows and ale". Cows come on a rope behind a handler, and did. Say it of beasts that need a cage only.
4. **The healer goes.** The hall's only medic was offered and taken while a wounded dwarf lay at home. She died of it. Add a line in the third column: "Nobody stays who can heal. 1 wounded lies here."
5. **Sneak or storm.** The screen does not open with the same choice each time. Let it open with the last one used for that kind of place, and mark it as clearly as the odds.

## How to reproduce

`out/t-playtest-46-saves/`: 1 and 2 `p-au12`; 3 `h-sp1`; 4 `f-au7-send3`; 5 any two places in turn.

## Done when

Each reads true from the save named, with a test for 1, 3 and 4.
