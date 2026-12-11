# T-1113 — The legend tells no siege and no loss

**Closed:** 2026-12-10, in b27c5905.

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

24 › The legend record is the story a fortress leaves. After three played years it tells only its firsts. The peril-4 fortress `three-years-p4-1` took a siege of 26 on day 190 and a raid of 17 nine days later, fell from 19 dwarves to 5, and kept the hearth with a handful of dwarves and eleven cats into Year 4. Its legend reads like a quiet fortress's: the first cavern, the first bar, the hearth lit, the first raid driven off (in Year 1), steel, and three kills of one enemy each. The peril-2 fortress beside it, which grew to 72 dwarves through four raids, reads almost the same. Neither says how many dwarves died, nor that a siege came. A new player reading the Legends screen cannot tell the fortress that was crushed from the one that thrived, except by the population number.

`m_raid` ("The first raid was driven off.") tells the first small raid; a siege is not told apart from it, and a raid that is not driven off is not told at all.

## What to do

- A line under the numbers: the dwarves who died in the fortress's life, `Dwarves lost 14` (the journal counts `CreatureDied` of a fortress dwarf; an older journal without the count shows no line).
- Milestones (content `milestones`, 03 § Milestones): the first siege survived ("A siege broke on the gate."), and the worst day, the day on which the most dwarves died when it is at least `LEGEND_BLACK_DAY_DEATHS` ("Day 4 of Winter, Year 2: nine dwarves fell."). Pick the threshold so a raid that kills two does not count; mark it *unmeasured*.
- Keep the graphical legend's layout: the new milestones are lines like the others.

## Tests

Unit: a journal fed a siege's `RaidEnded` (repelled) and nine fortress deaths on one day composes a record with the siege milestone, the black-day milestone and `Dwarves lost 9`; a journal saved before the change loads and composes as it did.

## Choices made

- **Where the new data lives.** The journal (system 24) keeps `lost`, `deathDay` (the day of the latest fortress-dwarf death and that day's count) and `blackDay` (the worst day: the tick of the death that made it so, and its deaths). Nothing existing could give them: the buildings' dead-dwarf records hold no day and miss deaths that leave no corpse, and the log is capped and absent from headless saves. All three are optional state fields written only once a fortress dwarf has died, so a fortress that loses none (the pinned `flat-test` hashes) hashes as before; a timeline with dwarf deaths or a broken siege hashes differently from master (new saved state and a new milestone), as any new journal field would. No `stateVersion` change: absent means none counted (`save-format.md`).
- **An older journal** loads with no count and shows no `Dwarves lost` line; it counts its dead from the load on. The record writes `dwarvesLost` only when it is above 0, so a fortress that lost none also has no line.
- **The siege milestone** (`m_siege`, "A siege broke on the gate.") is the first `RaidEnded` of a `siege` party that ended `repelled`, `wiped` or `withdrew`; one that escaped with loot is not counted. `m_raid` is unchanged.
- **The black day** is a milestone the record composes from the journal (it is not in `fortress.milestones`, since the worst day can change), dated and placed among the others by date, "The blackest day: 9 dwarves fell." (`milestone.m_black_day` with `{n}`). `LEGEND_BLACK_DAY_DEATHS` = 4, *unmeasured*: a raid that kills two or three leaves none.
