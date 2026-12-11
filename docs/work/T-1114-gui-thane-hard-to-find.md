# T-1114 — The Thane is hard to find

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

A late fortress has one noble, the Thane (10 § Titles), and the Thane's whims and moods matter. In the fourth play-test, with 72 dwarves in the hall, finding the Thane took a detour:

- Nothing on the map marks the Thane. The crowd at the hearth is 50 dwarves alike.
- The Units list marks a title holder with `♦`, but not which title; the name of it shows only on the status row when the row is hovered.
- Look's header names the profession, the age and the squad (`Miner · adult · Gate Guard`). The title is the last line of the view, `Title Thane`, below the relations and the equipment: at 1280 × 800 it is below the panel's fold on a dwarf with a full kit.
- Look on a tile with several creatures lists "Ulrik Bearfist Idle", with no word of the title.

## What to do

- Put the titles on Look's identity line after the squad (`Miner · adult · Gate Guard · Thane`), as the workshop's worker picker already does; keep or drop the `Title` line at the bottom (decide, and say so in `ui-screens/fortress-screen.md` § Inspection panel).
- Name the title in Look's creature list on a tile ("Ulrik Bearfist, Thane · Idle").
- In graphics mode, consider a small crown mark over a title holder's head at zoom 2 and up (23 § Graphical mode); only if it does not crowd the hall. Write the choice in 23.

## Tests

Unit: Look's identity line of a dwarf who is Thane and in a squad reads `Miner · adult · Gate Guard · Thane`; a tile's creature list names the title. Glyph goldens that show a titled dwarf's Look are re-recorded with the change.
