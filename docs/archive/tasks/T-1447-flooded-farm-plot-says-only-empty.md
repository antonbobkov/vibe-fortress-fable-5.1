# T-1447 — A cave farm plot the lake has flooded says only "0 growing · 0 ripe · 9 empty", for a year

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 7) · **Severity:** minor (the crag's only farm never sowed a seed, and nothing said why) · **Size:** S · **Needs:** — · **Status:** open

## Why

Craggycrag, an alpine site with no soil (`deep-327-1` (45,25)). The site summary says "Farm in a cavern or on mud", so on Summer 1, Year 1 I drew Farm plot #1 on the cavern floor at z17, by the lake: "Farm plot #1 made: 9 tiles (15 left out: 15 not soil)". Its tiles were dry cave loam on the map I read on Spring 11. I set dimcap for all four seasons, with 20 dimcap seeds in stock.

The plot never sowed a seed. On Summer 21, Year 2 its panel still read:

> Spring [ dimcap ▼ ] (20) … Winter [ dimcap ▼ ] (20)
> 0 growing · 0 ripe · 9 empty

and Stocks still had the 20 dimcap seeds. The test hook (read only) showed why: all nine tiles were under the lake, water level 5 and 6 (07: a tile flooded to level 4 or more is not plantable, and the producer makes no `plant` job for it). The cavern lake had spread over that part of the floor during the year (`crag-farm-flooded`). No alert, no line on the panel, nothing in Jobs. The fort starved to one dwarf in Summer, Year 2 with that plot as its only farm (my own gathering choices were the other half of it).

The panel counts empty tiles (`ui.zone.farm_crops` in `src/ui/panels/zones.ts`) without asking why they are empty. 07 already knows the reasons a tile is not plantable: a building on it, a floor that no longer qualifies, water at level 4 or more.

## What to do

- In the farm panel, count the tiles that are not plantable apart, with the reason: "0 growing · 0 ripe · 0 empty · 9 under water (a crop drowns at depth 4)". The same for "9 built over" and "9 no longer soil".
- Maybe also an alert, once per plot, when a plot set to a crop for this season has no plantable tile: "Farm plot #1 is under water: nothing can be sown there." It would also catch a plot flooded on purpose or by a breach.

## Spec

- `docs/02-systems/07-plants-and-farming.md` (§ Rules, Farm plots: tiles that are not plantable).
- `docs/02-systems/24-ui-and-input.md` (§ Panels: the Zones panel's farm plot).
- `docs/02-systems/04-fluids.md` (water spreading over a cavern floor), if the lake's spread was not meant.

## Tests

- A UI test: a farm plot with every tile at water level 4 shows "9 under water" and not "9 empty".

## Decision

(2026-12-22, build agent, owner away.) The panel line only: "0 growing · 0 ripe · 0 empty · 9 under water (a crop drowns at depth 4)", with "· N built over" and "· N no longer soil" the same way, each only when there are some. 07's reader gives the reason (`plants.unplantableReason(i)`, the producer's own test). The optional once-per-plot alert is left out: it is a new simulation event and save flag for a case the panel now explains; it can be a row of its own if play-tests still miss it. The lake's spread (04) is not looked at here.
