# T-1646 — System 27: the places of a region, their names, and how the hall learns of them

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** nothing · **Status:** closed

## What to do

§ 2 (both uses told apart, the content check, the alert line), § 4.1 to 4.4, 4.7, § 5.1, § 6. The new system `sorties` with its state, reader, tables `places.md`, the draw from the world's seed, and knowledge: rumoured, known, scouted, by traders' talk. Rows for all eight kinds may stand in the table; only beast caves are drawn until their wave is built.

## Done when

A fortress has a beast cave in reach on every seed tried, hears of it from a trader, and the same world gives two halls the same places.

## Decision

Built as [27](../../02-systems/27-sorties.md) and [places.md](../../03-content/places.md). All eight kinds have their rows; `PLACE_WAVE_BUILT` 1 shows beast caves alone, and a later wave is switched on by raising it. The places of a world are found on demand from the seed and nothing is added to the world's record; a fortress saves only the places it has heard of, each as it was on the day it heard.

## Changed from the design

- **The draw is one roll, not a chance and then a weight** (§ 4.4). Each kind has its own chance in a thousand. With 60 in a thousand and weights, a standard world gave most halls caves and barrows alone: 0.14 bandit camps and 0.45 goblin camps in reach, since few regions allow them and the weights only share out the 60.
- **Goblin camps also lie in any region of peril 2 or more, and bandit camps on any river** (§ 4.1). Within 18 of the goblins' home and on three biomes' rivers, 75% and 68% of halls on a standard world could have none at all. Now 3% and 31%.
- **Every kind takes part in the roll from the start**, those not built are hidden. So a later wave adds places and never moves one a hall has heard of.
- **Traders' talk has two steps.** The design has traders give rumours and scouts make a place known; the task has talk make it known. A caravan now tells of the nearest unheard place, and when there is none, more of the nearest rumour. Scouts are not needed to know a place, but only they count.
- **No draw decides whether a caravan talks.** It always does, at standing 0 or more, one piece of news each.
- **The nearest cave is this hall's.** Two halls near each other may differ in it, and in nothing else. A hall alone on an island (5% of a small world's regions, 0.2% of a standard one's) has none.
- **Goods grow with the strength a place is found with, not with the years** (§ 4.3 against § 5.1, which says goods do not grow). A single count does not grow at all.
- **Gems and flux follow the layers of the region's geology**, so sedimentary country has quartz from its sandstone, as its own maps do.
- **`grudgeKinds` is not here**; it belongs with the grudge book (T-1656).
- **Fixed places** (old halls, lairs, barrow fields on barrow downs) have their rows and rules in the content but are not placed yet. Their wave places them.
- **`[r]` was not quite free**: it turns a building while a building tool is armed. It still does; anywhere else it opens Our raids.
- Names are each their own within twice the reach, not in the whole world, which has more places than names.

## Progress

- 2026-12-25: built, with the first panel Our raids (one list) and the check of the word. Measured over 24 worlds and 6,268 halls ([27](../../02-systems/27-sorties.md) § Places of a region): on a standard world a hall has 3 caves in reach at the median, the nearest 5 days off, and 7 places of all kinds.
