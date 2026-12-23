# T-1507 — The alert for a lingering dead is cut before it says what to do

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 5) · **Severity:** minor — the sentence that teaches the feature is the part cut off · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Amberhollow, Spring 5, at 1920x1080: "Egil Hearthbeard has not left. Egil died on Day 2 of Spring and lies unburied at (35,78,z27). Look at Egil at night, or from Units [»". The strip gives a line one row, so "to read what would give rest; a coffin always will" is on screen only when the log is opened. It is the first a player hears of ghosts. Thunderrest, Autumn 7, the same.

## What to do

Put the remedy first and shorten: "Egil Hearthbeard has not left, and lies unburied at (35,78,z27). A coffin gives rest; Look says what else would." The date of death is on the Look card already.

## Spec

- `docs/02-systems/10-dwarves.md` § The lingering and its announcements (`announce.lingered`, `.lost`; the text is in `src/content/strings.json`).

## Tests

- With the longest dwarf name and the largest coordinates, `announce.lingered` and its `.lost` form fit the strip at 1920 px.
