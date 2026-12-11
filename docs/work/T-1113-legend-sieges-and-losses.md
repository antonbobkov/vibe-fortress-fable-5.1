# T-1113 — The legend tells no siege and no loss

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

24 › The legend record is the story a fortress leaves. After three played years it tells only its firsts. The peril-4 fortress `three-years-p4-1` took a siege of 26 on day 190 and a raid of 17 nine days later, fell from 19 dwarves to 5, and kept the hearth with a handful of dwarves and eleven cats into Year 4. Its legend reads like a quiet fortress's: the first cavern, the first bar, the hearth lit, the first raid driven off (in Year 1), steel, and three kills of one enemy each. The peril-2 fortress beside it, which grew to 72 dwarves through four raids, reads almost the same. Neither says how many dwarves died, nor that a siege came. A new player reading the Legends screen cannot tell the fortress that was crushed from the one that thrived, except by the population number.

`m_raid` ("The first raid was driven off.") tells the first small raid; a siege is not told apart from it, and a raid that is not driven off is not told at all.

## What to do

- A line under the numbers: the dwarves who died in the fortress's life, `Dwarves lost 14` (the journal counts `CreatureDied` of a fortress dwarf; an older journal without the count shows no line).
- Milestones (content `milestones`, 03 § Milestones): the first siege survived ("A siege broke on the gate."), and the worst day, the day on which the most dwarves died when it is at least `LEGEND_BLACK_DAY_DEATHS` ("Day 4 of Winter, Year 2: nine dwarves fell."). Pick the threshold so a raid that kills two does not count; mark it *unmeasured*.
- Keep the graphical legend's layout: the new milestones are lines like the others.

## Tests

Unit: a journal fed a siege's `RaidEnded` (repelled) and nine fortress deaths on one day composes a record with the siege milestone, the black-day milestone and `Dwarves lost 9`; a journal saved before the change loads and composes as it did.
