# T-1193 — The main screen shows how much food, drink, wood and other key stock is left

**Closed:** 2026-12-14, in 2e5c24e2.

**Source:** the owner's feedback of 2026-12-14 · **Size:** S–M · **Needs:** an owner pick of a mock-up · **Status:** open

## Why

The owner (2026-12-14): "on main screen have a summary of remaining food, wood (and other critical resources?)". Today the player opens the stocks panel to see these numbers.

## What to do

First mock-ups (2–4 options, ASCII and graphics mode, 80 columns and the large-text grid), the owner picks; e.g. A: a short line in the top bar ("Food 120  Drink 84  Wood 36  Stone 210"); B: a small corner box with icons in graphics mode and letters in ASCII; C: the same with a warning colour when a count is low (days of food and drink left for the population). Pick which stocks count as key (food, drink, wood, stone, maybe cloth, metal bars, ammunition) and say why. Counts come from the existing stock readers (no new sim work); a click opens the stocks panel. Then build the pick; spec 24 § main screen.

## Spec

`02-systems/24-ui-and-input.md` (main screen layout).

## Mock-ups

The owner picks; nothing is built yet. Contact sheet: `out/t-owner-ui-shots/t1193-sheet.png` (a row an option, a column a display: ASCII 80 × 50, graphics at Interface size 1 with 80 columns, graphics at 1.5 on the large-text grid with 53 columns; each the top of the game's own 1280 × 800 screen). The whole screens are `t1193-<now|A|B|C|Clow>-<ascii|gfx1|gfx15>.png` beside it. Code on branch `t1193-mockups` (not for master): `node test/mockups/t1193/run.mjs <outDir>` draws each option over the real fortress screen of `played-halls` (Autumn of year 1, 15 dwarves, a Gloam raid on the map).

**Key stocks** (all from the items reader, no new sim work): food (edible units) and drink, the two whose running out kills and that hints already watch; wood (logs), the first year's bottleneck for beds, barrels, charcoal and building; stone (raw stone), for blocks, workshops and walls, short only on a bare site; metal bars, for the weapons and armour raids call for; cloth, without which no wound is bandaged (the embark hint); bolts (bolts and arrows), the marksdwarves' ammunition. Left out: seeds (the farm panel shows them per crop), fuel, gems and the rest, which the stocks panel keeps.

- **A: a stock bar across the top of the map.** "Food 197  Drink 257  Wood 123  Stone 112  Bars 30  Cloth 5  Bolts 0  [s]". ASCII: words; on a narrow grid short words. Graphics: each count after its item's picture and word; at 1.5 the pictures alone (the word in the tooltip). A click opens Stocks. The map's notification cards move down a row under it.
  Pros: one row, read left to right at a glance; same place in both modes; fits 80 columns whole. Cons: takes the map's top row; raw counts do not say whether 197 food is a lot for 15 dwarves; at 1.5 the small pictures must be learnt.
- **B: a corner box at the map's top right.** The same seven, one a row: the item's glyph in its colour (ASCII) or picture (graphics), the word and the count, titled "Stocks [s]".
  Pros: words and pictures together, readable at every size; leaves the top row. Cons: covers a 15 × 9 corner of the map all the time (at 1.5 a large share of a 53-column view); the eye has to find it; same raw-count problem as A.
- **C: A's bar, food and drink as days left, low counts coloured.** "Food 52d  Drink 68d  Wood 123 …"; food and drink in days for the population (an edible item feeds a dwarf `HINT_FOOD_DAYS_PER_ITEM` days; drink reckoned alike here, unmeasured), yellow (alert colour) under 10 days, red (danger) under 5 (`HINT_FOOD_DAYS`); no wood, stone or cloth red, little yellow. The sheet's last row ("C, short of things") shows it with the counts set for the picture: food for 3 days red, drink for 8 yellow, 6 logs yellow, no cloth red.
  Pros: answers "how long until we starve" directly; the colour draws the eye only when something needs doing, so the bar can be ignored on a good day; costs what A costs. Cons: days are an estimate (the drink rate and the thresholds need setting from the needs' rates, 10 § Needs); mixes days and counts on one row.

**Recommendation: C.** It is A's one-row bar, which keeps the map's corner free and reads the same in both modes, with the two numbers that matter most turned into days and the warning colour only when a stock is short. Build: the bar as a fixed row above the map (not over it) so nothing is covered, the words at 80 columns in graphics mode too, the pictures alone on the large-text grid; the drink rate and the 10-day mark measured, not guessed.

## Decision (owner, 2026-12-14)

Option A: a stock bar across the top of the map: food, drink, wood, stone, metal bars, cloth and ammunition as counts, each after its word (ASCII) or its picture and word (graphics); a click opens Stocks. Both display modes, Interface sizes 1 and 1.5. The owner, later the same day: design and check at 1920 × 1080; no special narrow large-text variant unless it comes for free.

Build notes (the builder's, under the pick): the bar covers the map view's top row (as the mock-up drew it, and as the boxes over the graphical map cover theirs), rather than taking a layout row of its own: a new layout row moved every map rect, many tests' cell arithmetic and every iso golden other branches are re-recording now, for no gain the owner asked for. A pointer on the bar is off the map in both modes; the minimap, the raid banner and its tags, the feed's cards, the alert wash and the tutorial's box lay out under it; edge scrolling's top edge is the row under it. The seventh entry counts every `ammo` item (bolts, arrows and sling stones) and is called "Ammo", not "Bolts". Pictures are the top-level category pictures (`item-cat:food`, `drink`, `wood`, `stone`, `bar`, `textile`, `ammo`), which every stock has. Where the bar is too narrow (graphics at 1.5 with a panel open, 44 columns), the picture goes against the word, then the words go (pictures and counts, the word in the tooltip): it came for free from the fitting, so it is in; glyph mode keeps the words and leaves off what does not fit. A follow-up: in glyph mode at the map's north edge the bar hides the world's row 0 (`docs/work/T-1209-glyph-view-row-under-stock-bar.md`).

## Progress

- Built: `src/ui/stock-bar.ts` (`stockEntries`, `drawStockBar`, `stockBarRect`, `underStockBar`), `HUD_STOCKS` in `src/ui/constants.ts`, drawn from `FortressScreen.drawScreen`. Spec: 24 § Fortress screen layout (and the tuning table), `ui-screens/fortress-screen.md`. Tests: `test/unit/ui/t1193-stock-bar.test.ts`, `test/e2e/stock-bar.spec.ts`.

- Gates: CI run 49362035539 green (e2e: 63 passed). Before/after pictures: `out/t-owner-ui2-shots/`.
