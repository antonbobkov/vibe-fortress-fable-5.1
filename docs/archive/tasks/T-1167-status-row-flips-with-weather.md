# T-1167 — At 80 columns the status row's date flips between its long and short form as the weather changes

**Closed:** 2026-12-13, in 838f6da3.

**Source:** [play-test 9](../../../reports/audits/2026-12-13-playtest-9.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

On 1280 × 800 (80 columns) row 1 of the status bar is just wide enough for "Day 27 of Summer, Year 3 ☾ clear 32°C ☺ 79 ☻ Unhappy z 27 ►►► 4×  [Esc]  [?]". When a longer field comes along, `statusShort` shortens the date and the weather together (`fortress-screen.md` § Status row 1): "19 Sum Y3 ☁ ☺ 79 ☻ Unhappy z 27 ►►► 4× slow  [Esc] menu  [?] help". What tips it is small and frequent: the weather word ("overcast", "rain" against "clear"), `slow`, `$` while a caravan is near, `+n` patients and `!n` hostiles.

Over 30 minutes of the reference fortress at 4×, the row changed form at least five times (`out/t-playtest-9-shots/x-status-rows.png`, one row a minute). Each time the date changes its words, every field after it moves, and `menu` and `help` come and go at the right edge. At 4× the weather changes every few seconds of play, so a player sees the row jump. It is the "UI switching look" kind of thing the owner notices.

## What to do

Shorten the weather before the date. A `StatusShort` of four steps: 1 the weather to its glyph alone (its tooltip and, in graphics mode, its icon say the rest), 2 the date to `1 Spr Y1` as well, 3 the hall spirit to `♥`. The weather's words are what change most; with them gone first, the date stays long at 80 columns in every weather. Spec: `fortress-screen.md` § Status row 1 (the order of the shortenings), and the `StatusShort` comment in `src/ui/status.ts`.

## Tests

Unit (`status` tests): at 80 columns with weather `overcast`, 79 dwarves, `!10`, `$` and `4× slow`, row 1 keeps "Day 27 of Summer, Year 3" and shows the weather glyph alone; at the large-text width the date still shortens as before. Goldens with a status row at 80 columns stay as they are unless their weather word did not fit.

## Progress

Done on `t-ui-small2`, as proposed: `StatusShort` 1 the weather's glyph alone, 2 the date short as well, 3 the spirit `♥`. At 80 columns the date now keeps its words in every weather, `$`, `!n` and `slow` included (the unit test's worst row fits with the weather a glyph). What still moves at 80 columns when the weather word comes and goes: the fields after the weather, and the field spacing (3 cells or 1). The date at the left no longer changes, which was the visible jump.
