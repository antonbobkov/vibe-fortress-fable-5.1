# T-1882 — The hall's best healer leaves with a raid, and nobody says so

**Source:** [play-test 66](../../reports/audits/2026-12-30-playtest-66.md), finding 3 · **Kind:** words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

Spring 1 of Year 4: the send screen put the hall's better medic in the raid's "Medic" row by itself, and I sent it. Two days later an ambush was fought in the open at home. Three dwarves bled to death in the field, and three more in the night after it, with the lesser medic at work.

The screen says much of what the hall gives up: "More than half of the hall's fighting skill goes with them", "5 soldiers stay". Of the healer it says nothing.

**Proposed:** a line beside those, when who goes is the hall's best at healing and at least two levels above the best who stays: something like "Kari is our best healer. At home the wounded will have Otta, a novice." The same for a hall that is left with none. The row could also offer the second best first; I would rather it told me.

**Check:** `out/t-playtest-66-saves/s23-wi28-winter-end` (the day before), `s24-sp3-ambush` (what followed). A unit test on the send screen's lines.
