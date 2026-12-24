# T-1529: artifacts and inspirations, measured

**Task:** T-1529 · **Date:** 2026-12-24 · **Code:** branch `t-art-measure` · **Source:** section 11 of [the design](../designs/2026-12-23-artifacts-and-inspiration-detailed.html); [the work file](../../docs/archive/tasks/T-1529-artifact-measure.md)

## The table

A number that failed was changed, not its bound.

| What | Bound | Figure before | Verdict | Changed to | Figure after |
|---|---|---|---|---|---|
| Old edge (3 points) | kills 25% to 40% sooner | 22% | failed | +30% damage to +50% | 34% |
| Light in the hand (3) | the same | 20% | failed | three sizes smaller to four | 28% |
| Bloodletter (3) | the same | 27% | met | | |
| Helm-splitter (3) | the same | 17% | failed | the head three times as likely to five | 26% |
| Heart-heavy (2, a price) | about 2 points' worth or more, 15% to 27% | 18% | under Thirsting's | +50% to +75% | 27% |
| Thirsting (2, a price) | above Old edge, for its price | 27% | under the new Old edge | +40% to +60% | 35% |
| Kind-killer (1 to 4) | above Old edge on its own kind | 34% | no better than the new Old edge | +50% to +75% | 41% |
| Stalwart (3) | its wearer dies 25% to 40% later | 12% | failed | +5 armor to +8 | body 28%, legs 22%, head 12% |
| Staunch (2) | about 2 points' worth | body 17%, legs 12% | as much a point as Stalwart | | |
| Heavy (−1) | about a tenth worse | 8% | near enough | | |
| Frugal, Far-speaking | do something on every channel | nothing on some gems | failed | the gem is drawn among those the traits work on | every one |
| Hearth-warm | on a third of worn items at most | 61% | failed | three other one-point rows fit more pieces | 26% |
| A maker reaches 12 | first between years 2 and 4 | 8 of 15 halls in year 3, days 231 to 312; none sooner | met, by the halls that got there | | 8 of 12 halls, days 231 to 389; four had none in five years |
| Offers a year from year 3 | 1 to 3 | 1 in 15 halls by the end of year 3 | failed | chance a season 4% to 40%; rest 112 and 56 days to 56 and 28 | met by halls with a master: 1.4 a year from the day there is one (28 in 8 halls) |
| Yeses made | 70% to 85% | 1 of 11 with the first player, 13 of 27 with a better one | failed | see below | over the bound, on few: all 10 offered by day 365 were made. Of the 18 later ones 4 were made and 14 still open at the end; 70% in poorer halls with ideas forced early |
| Ready to made | 10 to 20 days | 7 to 8 days | failed | 6,000 ticks to 10,000 | 11 to 21 days, the middle 13 |
| Artifacts by year 5 | 3 to 5, every road | not reached: next to no offers | not settled | | 1.5 a hall from ideas and traders alone, 2.3 in halls with a master |
| Old work's price | a rich hall of year 3 or 4 can pay, with an effort | deepsilver 16,200 to 108,000, and 2.5 times that where the site lacks it | failed | sold at its worth and the markup, no more | deepsilver 5,400 to 36,000, the middle 10,800 |
| Old work brought | now and then from year 3 | never: no hall had the reputation | failed | reputation 50 to 5, 60‰ to 150‰ | 8 in 24 hall-years of years 4 and 5 |

## The traits

Pairs in the real combat code, level 8, 500 a row, against a gloam warrior in copper and one in iron, a trollkin and a troll; a cave crawler and a giant spider are in the data. Four iron weapons (great axe, axe, warhammer, maul), a steel great axe and a steel spear. "Sooner" is the share of the ticks to kill that the trait saves, the mean over those foes. `test/perf/t1529_trait_arena.test.ts`; runs 51526567917, 51526582120, 51526596777, 51526611287.

| Row | Great axe, iron | Great axe, steel | Axe | Spear, steel | Warhammer | Maul | Mean |
|---|---|---|---|---|---|---|---|
| Old edge 30% | 23 | 12 | 19 | 16 | 25 | 36 | 22 |
| **Old edge 50%** | 29 | 21 | 34 | 30 | 50 | 38 | 34 |
| **Thirsting 60%** | 29 | 22 | 38 | 32 | 50 | 40 | 35 |
| **Killer 75%**, on its kind | 35 | 36 | 42 | 36 | 55 | 44 | 41 |
| Helm-splitter ×3 | 14 | 16 | 12 | 7 | 23 | 27 | 17 |
| **Helm-splitter ×5** | 22 | 27 | 22 | 13 | 36 | 39 | 26 |
| Heart-heavy 50% | 15 | 4 | 16 | 14 | 34 | 24 | 18 |
| **Heart-heavy 75%** | 22 | 22 | 26 | 19 | 41 | 31 | 27 |
| **Bloodletter ×2** | 27 | 22 | 26 | 32 | | | 27 |
| Light in the hand −3 | 19 | 22 | | | | | 20 |
| **Light in the hand −4** | 27 | 30 | | | | | 28 |

- Damage works in steps: a blow counts by the grade of the wound it makes, so 30% more often changes nothing and 50% does, and 60% is little better than 50%. That is why the paper figure for Old edge was so low, and why a trait can be worth 21% on one weapon and 50% on another. No one number is inside the bound on all six; these are inside it on the mean, and on the iron great axe the bound names, but for Helm-splitter there (22%).
- Killer and Thirsting are read off the rows of plain damage: the arena showed the three the same at the same percent.
- Stalwart at +10 is 38% on the body and still 12% on the head, which few blows find. At +8 the body is inside the bound; a stronger one would pass it by for the sake of the helm, and a captain may wear it.
- Fights are won more often too: against the warrior in iron, a plain great axe wins 75%, with Old edge 85%, with Light in the hand 89%, with Bloodletter 88%.

**For the captains.** Old edge and the killer (Dwarf-killer) are on the captain's road, so the captain's piece was played again with these numbers: its bound holds, with 29 dwarves killed in 81 raids and sieges with the strongest weapon and 29 without ([T-1523](../../docs/archive/tasks/T-1523-artifact-captains.md)). A captain in Stalwart armor was not played.

## Inspirations

The three-year script with a player on top that says yes to all, orders the recipes, asks the caravans, buys, studies and builds the workshops, and butchers for bones. `test/perf/t1529_years_probe.test.ts`. The old numbers: 15 of the 20 seeds for three years (runs 51530919115, 51537807116, 51537810139). Ideas forced at level 6, to have enough of them: 10 seeds for four years (51562286955, 51562290391). The final rules, with master's T-1543 merged in: 12 seeds for five years (51583083665, 51583087498, 51583091675, 51583095450).

| Final rules, twelve halls | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|---|---|---|---|---|---|
| Offers, all halls | 0 | 0 | 5 | 10 | 13 |
| Artifacts held at its end, the mean | 0 | 0 | 0.3 | 0.7 | 1.5 |
| The same, the 8 halls that got a master | 0 | 0 | 0.5 | 1.0 | 2.3 |

- **Only the crafter gets there.** Every master of level 12 or more was a crafter, because the script makes trade crafts. A second master, such as a smith who arms a large squad, should bring more offers; that was not measured. The four halls without one were two of peril 4 and two poor ones.
- **Nearly every idea was a bone blade**, since `inspired_crafting` knows only blades of bone and obsidian. Filed as a follow-up.
- **Why yeses failed before.** What was missing was nearly always the stuff itself. Four changes:
  - obsidian is asked for only where it lies in the hall. Of seven ideas that asked for it none was made, three lapsed and four were open at the end. The script never casts any, so a player at the magma might have. T-1543 had it as always within reach;
  - at most one line the hall is *short* of, where one bone of four used to count as having bones;
  - held 168 days and more, not 112, so that each people's caravan comes once after it was asked;
  - more chances a year, so that a lapse costs less.
- **Is it too easy now?** Ten of ten is over the bound's 85%, but ten are too few to tell it from 80%. The 14 open ones say nothing yet: a hold is 168 days or more, and the oldest came on day 393. With ideas forced at level 6, in poorer halls, 32 of 46 were made (70%). The numbers were left there.
- **3 to 5 artifacts by year 5** is not shown. The script opens no vault, and every one of the twelve maps had two; no captain's piece was counted. A hall with a master that also opens its vaults would be in the bound; one without would not. Year 10 was not run.

## Traders

| Year | Goods traded away, the 8 halls with a master | The other four | Wealth, all twelve halls |
|---|---|---|---|
| 3 | 7,000 to 14,000 | 300 to 1,700 | 13,000 to 111,000 |
| 4 | 3,000 to 36,000 | 300 to 5,400 | 26,000 to 183,000 |
| 5 | 22,000 to 64,000 | 3,700 to 7,000 | 56,000 to 204,000 |

- **The price.** Deepsilver work cost three times its worth with the Mountainhome, and two and a half times that again as a scarce good. An artifact is now worth to every people what it is worth, bought or sold, so none can be bought from one and sold to another at a gain. The middle piece of deepsilver, 10,800 ☼, is a rich hall's whole trade of year 3 and a third to a half of a rich one's in year 4. The dearest, 36,000, is all of the best year 4. Prices are from the price table (`test/perf/t1529_prices.test.ts`): no deepsilver piece came in these runs, since none had the reputation of 20.
- **The reputation.** A trade gives 5 at most, a year takes 1 back, and each people comes once a year. The halls stood at 0 to 4 at the end of year 3 and at 2 to 12 in year 5. By trade alone 50 is more than ten years away; gifts give up to 10 a caravan, and the script gives none. Old work now needs 5, and deepsilver among it 20: about year 7 by trade alone, or two rich gifts sooner. Filed as a follow-up for the other bands.
- **How often.** Eight came to twelve halls in years 4 and 5, one hall-year in three, at 134 to 1,440 ☼. The player bought five of them. None came in year 3.

## The one-point rows

Hearth-warm was the only one-point row that fitted clothing or leather. Singing and Lantern-bright now fit every armor piece, and Wide-brimmed is Rain-shedding and fits all that is worn. No weight was needed, and fewer points are lost than before (a gambeson 0.19 to 0.03) but for the runed robe (0.22 to 0.27). Cloaks and tunics still lose 0.7, for want of rows.

## Of section 11, not measured here

- The captain's piece and its invariant are T-1523's. Vaults by depth were measured in T-1521 (60, 26 and 14 in a hundred) and the generator's shares in T-1528.
- Not measured: metals refused, Dread-song, Arrow-turner in the gallery, the kit bonus, worth and renown, theft, the cost of the scans, Rock-eager's output.

## Data

[The arena](../data/2026-12-24-t1529-trait-arena.jsonl), [the halls](../data/2026-12-24-t1529-years.jsonl). Prices: `test/perf/t1529_prices.test.ts`; shares of worn rows: `test/perf/t1529_draws.test.ts`.
