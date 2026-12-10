# T-1091 — At 24 px cells the one-cell pictures stay 16 px

**Closed:** 2026-12-10, in 766e520a.

**Source:** T-1083 (graphics `Auto` draws 24 px cells at 1920 × 1080), seen in its screenshots (`out/t1082-first-view-shots/after/panel-u-1920x1080.png`, local, made again by the step below) · **Size:** S · **Needs:** — · **Status:** open

## Why

Since T-1083 a 1920 × 1080 window draws the interface at 1.5×, 24 px cells. The words grow (the font is drawn at 3× its 8 px design), but a one-cell picture is "grown by a whole factor to fill the cells as nearly as it can" (24 › Graphical interface › Marks): a 16 px picture cannot double in 24 px, so the Units list's portraits, the status bar's icons, the Look view's skill icons and the panel titles' icons stay 16 px with a 4 px margin, small beside their words.

- Reproduce: `node scripts/screenshot.mjs test/fixtures/played-fortress.deepholm --screen --display graphics --window 1920x1080 --keys u`.

## What to do

- Draw a one-cell picture at the cell's size where its art is drawn by code at any size (the portraits, the code-drawn interface icons), or allow a 1.5× growth by nearest-pixel scaling for the 24 px cell only, so the pictures keep their share of the cell.

## Tests

Unit: at 24 px cells a portrait mark's opaque pixels span at least 20 px; the 16 px goldens are unchanged.

## Decisions

- The 1.5 growth, not redrawing at the cell's size: the interface icons are drawn by code on a fixed 16-pixel grid, and redrawing them at any size is a much larger job. `fitIcon` takes the interface's scale (cell px / 16): where it is not whole (24 px cells) a picture may also grow by a whole multiple of 1.5, to the nearest pixel, so a 16 × 16 icon fills its 24 px cell and the two-cell pictures (recipes, Build, trade, stockpile, embark) keep their share of 48 px. At 12, 16 and 32 px cells the rule is the whole factors as before, so the 16 px goldens are unchanged.
- Portraits are drawn at their size already; what kept a list row's portrait small at 24 px was its rim (from 24 px up), which took 2 px a side. A portrait has a rim only when it is more than one cell tall (the creature view's 4 × 2), so a list row's portrait is the bust at 24 px. A species' portrait grows its picture by the same rule as an icon.
- Spec: 24 › Marks, Icon and § Portraits; 23 § Canvas and cells (Auto); `graphical-mode.md` § UiMark.
