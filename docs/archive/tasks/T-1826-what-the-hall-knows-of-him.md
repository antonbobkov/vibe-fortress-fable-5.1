# T-1826 — The card does not know what the log told

**Closed:** 2026-12-27, in 613efa9a4, 2cba9ba66.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 7 · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

The log makes persons, and forgets them. Frida carried two dead home as a child; Leif was found under the table after a Thane's supper and killed a giant spider; a cat adopted Dagr. None of it stands on their cards. Dagr was the cook and the Thane, and his coffin says "Recruit". Nobody marked the death of the last of the first seven.

Three weeks of each spring and half of the third winter had no line about a person (Spring 3 to 28 of Year 2, Spring 14 to 28 and Winter 5 to 13 and 15 to 18 of Year 3). The player skipped them.

Lines that came twice: "Could not sit still. Can now." and "Never found the same tool twice." on two coffins each in one tomb; "corrected the size of it, upward" in two autumns; "a grander hearth hall" as the wish of three Thanes.

## Cause

- "Recruit" is `militaryTitle` with no weapon skill (`src/systems/workshops/professions.ts:39`), kept at the death as the profession of whoever is in a squad.
- The coffin's last sentence goes by the first trait alone.

## Ideas

1. **On the card, "What the hall tells of him"**, three to five lines, newest first: how he came, whom he carried home, what he slew, whom he sat up with, that a cat has him.
2. The coffin names the best craft, and Thane if he was one.
3. The last of the first seven has a line of his own, and the Night of Names says it.
4. No last sentence twice in one tomb; no tale's end twice in three years; a new Thane does not wish what one before him got.
5. For quiet weeks one small line about a person every few days, out of what is true that day. T-1800 looked at the empty weeks of summer and autumn; these were spring and winter.

## Done when

A player who opens a card after two years reads there what he remembers of that dwarf.

## How to reproduce

`s32-sp1-y4-end` (Leif, Frida, the tomb), `log-all.txt` in the main checkout's `out/t-playtest-60-saves/`.

## Decision

Done as described, with these choices:

- The card's lines come from a memory of deeds in the UI's state, begun with the hall (24 § Inspection, What the hall tells of him). It costs 135 to 285 bytes a dwarf, 27 to 56 compressed. A hall older than it knows only who came with the wagon, the day the others came, the hall's moments and the kills.
- The section stands above the mood, not under it: the thoughts of a long life would push it out of sight.
- The heaviest deed comes first and the newest among equals, not strictly the newest.
- A new Thane may wish what one before him got when nothing else is left to wish.
- The quiet weeks have 79 lines (24 § Announcements and the log, Quiet weeks), none twice in three years. Lines about a day's work rest on what the hours showed, which is not saved: after a load they wait a few days.
