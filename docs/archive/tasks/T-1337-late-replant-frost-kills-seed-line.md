# T-1337 — Farmers replant after a late harvest, and frost kills the crop and its last seeds

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

Farm plot #2 at Brambleford had barley for spring and flax for summer, with 10 flax seeds from the embark. The summer flax ripened and was harvested, and each harvest returned one seed (07 § Seeds). The farmers then sowed the same 10 seeds again late in summer, as the plants job producer does for any empty plot tile with a seed in stock.

Flax needs 24 days at 100% (4 stages of 6). Sown with a few days of summer left, it could not ripen. On Autumn 6 the log said "Frost killed 10 plants of flax on Farm plot #2." Every flax seed the fortress had was in those plants. From then on the summer row read "flax (0)" for three years. Flax is the only linen fiber the embark brings, so Cloth stayed at 4–5 all game.

T-516 added a red note to the plot panel: "Sown now, flax cannot ripen…". But the replant happens on its own, with no player choice. The note helps only if the player happens to look at the plot panel in the last days of summer. The trade-off "a player may still choose to sow late" isn't a choice the player made here.

## What to do

- The plants job producer doesn't create `plant` for a surface tile when the crop sown today cannot ripen before its growing seasons end. Use the same reckoning as the panel's note: 07 § Farm plots, days left at the season's growth percent, less `SOWING_MARGIN_DAYS`. The seed stays in stock and the tile waits for the crop's next season.
- The plot panel's note then reads "Too late to sow flax this year: the seed is kept for spring." in place of the red warning.
- A player who wants to gamble can still sow late, if the owner wants that kept. Offer it as a per-plot toggle ("sow late: off") rather than the default.

## Spec

- `docs/02-systems/07-plants-and-farming.md` § Farm plots (the `plant` producer rule and the note), § Seeds.
- `docs/04-implementation/ui-screens/panels.md` (the plot panel's note).

## Tests

- A unit test: a flax plot whose crop is harvested with 5 days of summer left produces no `plant` jobs; the seeds remain in stock; on Spring 1 the plot is sown.
- A UI test of the note's new wording.

## Done

- The plants producer does not make a `plant` job for a surface crop (not under a skylight) that cannot ripen before its seasons end, sown today (`ripensInTime`, the reckoning the panel's note uses). The seed stays in stock.
- The plot's red note: "Too late to sow flax this year: the seed is kept for spring. It needs 24 days to ripen; 9 are left." ("…now: the seed is kept for autumn" when the next season it ripens in comes this year).
- The three-year script's autumn turnips, which frost always killed, are no longer sown.
