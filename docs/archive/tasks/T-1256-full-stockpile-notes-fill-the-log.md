# T-1256 — "Stockpile is full" notes come every day in a big fortress and fill the log

**Closed:** 2026-12-16, in 9c2633656.

**Source:** play-test 16 (`reports/audits/2026-12-16-playtest-16.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

A big fortress has stockpiles that stay full: Silverstair's food and drink piles are full most days in year 3. Each time a pile fills again after a dwarf takes an item, the game posts "Stockpile #3 (Drink) is full." (`announce.stockpile_full`, a note). Lines of the same day merge into "×2", "×4", "×6". The next day starts a new line.

Over a winter, the log at Silverstair read, day after day: "Stockpile #5 (Food) is full.", "Stockpile #3 (Drink) is full. ×2", "Compost heap #1 is full. ×4", "Stockpile #6 (Custom) is full. ×6". By Summer 21 of Year 4, the filter "is full" matched 96 of the log's 376 lines, a quarter of it: Stockpile #3 (Drink) on 14 of the first 20 days of summer alone (`reports/audits/2026-12-16-playtest-16/full-notes.webp`). The lines that matter (a dwarf miserable, a workshop waiting for a barrel, the dead waiting for burial) were among them.

The note is news once: the pile is full, make another or empty it. After that the condition stands, as food about to rot does. The standing alerts already fold into one line with "(N days)" (24 § Announcements and the log). This note does not fold, as it is not an alert.

## What to do

- Fold `announce.stockpile_full` (and the compost heap's line) the way standing alerts fold: one line per pile, "(6 days)", moved to the newest place.
- Or post it only when a pile fills after it has had room for a whole day, so a pile that stays full says so once.

## Spec

- `docs/02-systems/24-ui-and-input.md` § Announcements and the log (standing alerts and `LOG_STANDING_ALERTS`): let notes of standing conditions fold too, or name this one.
- `docs/02-systems/13-items-and-storage.md` § Player-facing behavior (the full-stockpile announcement).

## Tests

- A log test: a pile that is full on five days running gives one line marked "(5 days)", not five.

## Decision

Throttle, in the log: a full stockpile is told once a season. While the log holds a line of `announce.stockpile_full` with the same words (the same pile by its name) from the current season, a repeat adds no line, no "×n" and no card. The keys are listed in a new constant, `LOG_SEASON_NOTES`, beside `LOG_STANDING_ALERTS` (24 § Announcements and the log); 13 § Registrations already said "once per stockpile per season", which the code had never done.

- **Why not fold it as a standing alert.** A fold counts days in a row and a day without the note ends the run; the play-test's drink pile came on 14 of 20 days, with gaps, so it would still be several lines, and each folded line moves to the newest place, so the strip would show it nearly every day. Once a season is one line per pile per season, and a pile that is full and then emptied and full again in the same season is the same news.
- **Why not in the simulation** (13's `StockpileFull` only after a whole day with room): the event also re-arms the `noHome` items, and a sim change would move world hashes and need a sweep for a wording problem. The check reads the log's own lines, so it needs no new saved state and a loaded fortress keeps it.
