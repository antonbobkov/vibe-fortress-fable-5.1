# T-1775 — Digging stands still for days, and the Jobs panel says only that it is open

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Spring 6 to 12, Year 2: 160 tiles to dig, about eight cut. The panel's rows: "open 6 days", "in its turn". The hall had three picks. Hrolf Runebrook, Mining 9, drilled in the barracks with one. The two others were with dwarves who hauled all day, since every labor stood at 5. With Hrolf out of the squad and mining at 1, some 75 tiles were cut in one day.

## Cause

T-1720 names the picks when *all* of them are with dwarves who cannot use them (`src/ui/job-wait.ts`). Here one was, and two dwarves had a pick and other work. No single row's reason was wrong; the sum was missing.

## What to do

1. When ten digs or more have been open for two days, the Jobs panel's Mining group has one line under its title: "160 digs, 3 picks: Hrolf Runebrook drills with one, 2 are hauling. [l] sets mining first, or make another." The same for axes and felling.
2. When a dwarf who holds one of the hall's last three picks is put into a squad, the squad page says: "He keeps one of our 3 picks."

## Done when

In save `s4b-anvil` of play-test 56, six days on, the line stands there and names who has the picks.
