# T-1785 — The far shore is an aim, and nobody says so

**Closed:** 2026-12-26.

**Source:** [play-test 55](../../../reports/audits/2026-12-26-playtest-55.md), finding 5 · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** [nobody can cross the lake](T-1782-nobody-can-cross-the-lake.md) · **Status:** open

## What was seen

The two best hours of the play began with my own small work: two planks over a strait, two tiles of rock cut through. Behind them lay the rest of the cavern, with its wood, a grove that shines, and a troll. I chose the danger, and so what followed was my story.

The game did not offer it. A cavern lies in four to eleven pieces, the hall walks on one, and one may take it for the whole. After the first weeks nothing down there wanted anything of me: from Wi14 Y2 to Sp9 Y3 the second cavern lay open, and I looked on.

## What to do (own pick)

1. When a scout has seen the hall's piece, he says what lies beyond and where it is nearest: "The cavern goes on across the water to the west. Two floors at (70,24,z17) would reach it." Once a piece, with the view on the strait. Only pieces already seen.
2. Threats, beside the cavern's row: "Across the water: 2 cave crawlers." So the price stands beside the offer.
3. When the way is made, someone says a word over it, as at the thresholds: "Now it can walk to us, too."
4. Something on the far side that is worth it is mostly there already: the grove, ore in the rim, glowcap. The scout's line names one that has been seen.

## Done when

In `T13-wi25` the line comes with (70,24,z17), and in `T22-sp9y3` with the two tiles of rock at (36,18,z10).

## Decision

As picked, 1 to 4. The line comes from a dwarf who stands on the ground of the hall's piece, at most one every three days a cavern (`FAR_SHORE_REST_DAYS`), and only of a shore of 60 tiles or more that somebody has seen, at most six tiles away (floors over water, or rock to dig). T13-wi25: "2 floors at (71,24,z17)", the strait of the play-test, one tile east since a bridge may go cornerwise. T22-sp9y3 names the near one of two shores, in the south (86,67,z10); the one at (36,18,z10) was not named in the two days I played on: a cavern has one offer at a time, the nearest. Threats keeps the offer with its price until it is crossed; a click goes there.
