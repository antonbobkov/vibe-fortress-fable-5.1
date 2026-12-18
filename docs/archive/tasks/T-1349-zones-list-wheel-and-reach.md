# T-1349 — With 71 zones, the Zones list shows 26, the wheel doesn't scroll it, and the hearth hall is 63 presses of Tab away

**Closed:** 2026-12-17, in 718424246.

**Source:** play-test 25 (`reports/audits/2026-12-17-playtest-25.md`, finding 2) · **Size:** S · **Needs:** the Zones panel's list · **Status:** open

## Why

In Summer, Year 4 of the three-year fortress (save `three-years-p2-3-day336.deepholm`, Measure run 50169136324), the Thane wished for a grander hearth hall. I opened Zones `[z]` to find the hall. The fortress had 71 zones: 10 stockpiles, 30 farm plots, a pasture, 21 bedrooms, a dining hall, the hearth hall, a tomb and more. At 1920 × 1080 (`zones-list.webp`):

- The list showed its first 26 rows, Stockpile #1 to Farm plot #16.
- The mouse wheel over the list did nothing, down or up. Spec 24 says the wheel over a panel laid over the map scrolls it, and it does scroll Jobs.
- The arrow keys moved the map cursor, as the zone tool's do.
- `Tab` moves a focus down the list and scrolls it (panels.md § Zones). The hearth hall was the 63rd press.
- The list has no filter and no way to jump to a kind.

A late fortress's rooms are below its farms in the list, so the zones a player wants late are the hardest to reach. The hearth hall's panel, once reached, was good: "Grand at 400: 228 to go · enclose it for x1.5 · Raises it: smooth 1 tile (+2)" (`hearth-hall-panel.webp`).

## What to do

- Scroll the list with the wheel, as the other lists laid over the map scroll.
- Make finding a zone quick in a list of 70. Options:
  - a `/filter` like the Log's and Stocks';
  - the kind letters (`s`, `f`, `b`, `h`...) jump to that kind's rows once a list is focused;
  - fold each kind into a header row with its count (`Farm plot ×30`) that opens on `Enter`.
- Pick one and record it in panels.md § Zones.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Zones.
- `docs/02-systems/24-ui-and-input.md` (the wheel over a panel laid over the map).

## Tests

- A UI test: a fortress with 71 zones; a wheel step over the list scrolls it.
- A UI test of the chosen way of finding a zone (the filter, or the kind letter).

## Progress

- Chose the `/` filter (panels.md § Zones): the kinds' letters already choose a kind to make, and header rows would add a step to every zone. `/`, `hearth`, `Enter`, `Enter` opens the hearth hall; the title reads "Zones · 1 of 71 · filter: hearth"; a text that keeps nothing reads "No zone of that name."; the filter ends with the panel.
- The wheel over the list scrolls it three rows a notch (a focus scrolled out of view is let go). The rows fill the panel to its keys line, which now reads "Tab next · Enter open · / filter".
- Tests: `test/unit/ui/t1349-zones-list.test.ts` (71 zones at 1920 × 1080: the wheel scrolls to the last zone and back; the filter finds the meeting area under 70 stockpiles and Enter, Enter opens it; no match; ends with the panel). `t703-sidebar-fit` expects the new keys line.
- Screenshots: `out/t-late-fixes-shots/t1349-zones-list-graphics.png`, `t1349-zones-filter-graphics.png`, `t1349-zones-filter-glyphs.png` (the play-test's day-336 save, 71 zones).
