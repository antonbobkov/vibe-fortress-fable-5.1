# Bins from the start? 2026-12-30

**No: stockpiles should not have bins from the start.** The plain rule hardly helps: idleness over nine years does not move, and in play-test 63's full halls it fell by 2 dwarves of 31 in one and not at all in the other, because a full stockpile has no free tile to set a bin on. Bins do help a full hall once what already lies on the stockpile is packed into them (31 idle became 11, and 32 became 3), but thieves then carried off two and a half times as much, and over nine years idleness fell by only 3 points in 100.

Asked by [T-1864](../../docs/work/T-1864-full-stockpiles-idle-hands.md), way 2. The game is unchanged; what was played is on the branch `t-bins-measure-arm`, which is never merged.

## What was played

- **Plain:** a stockpile that takes small goods (food and drink stockpiles apart) may have a bin for every four tiles, keeps one empty and fetches more as they fill, as a Food stockpile does with barrels.
- **Packed:** the same, and what lies loose on such a stockpile goes into its bins, ten things an hour; a full stockpile has the bin set down where one such thing lies.

In both the player orders the bins at the carpenter's, ahead of the barrels: the game makes no container by itself, for barrels either. Without that order nothing at all happens: no hall of the base had a bin at any year's end, and play-test 63's Year 11 hall plays the same to the last figure.

## What came of it

| | As it is | Plain | Packed |
|---|---|---|---|
| **Play-test 63, Year 11, ten days** (about 95 dwarves, 3 plays each) | | | |
| Idle | 31 | 29 | **11** |
| Hauls | 162 | 194 | 619 |
| Things waiting for room at the end | 3,681 | 3,654 | 3,306 |
| **The same hall, Year 12** | | | |
| Idle | 32 | 32 | **3** |
| Hauls | 143 | 134 | 914 |
| Things waiting for room at the end | 4,634 | 4,642 | 4,151 |
| **Twelve halls of nine years** (change, 95 in 100) | | | |
| Idle, Year 3 | 12% | 11% (−4 to +1) | 11% (−5 to +1) |
| Idle, Year 5 | 24% | 24% (−3 to +2) | 20% (−5 to −2) |
| Idle, Year 7 | 34% | 29% (−8 to −1) | 30% (−6 to −2) |
| Idle, Year 9 | 35% | 35% (−2 to +3) | 34% (−4 to +2) |
| Loose things, Year 9 | 8,840 | 7,710 (−2,030 to −160) | 8,030 (−1,500 to −260) |
| Hauls | 18,900 | +1,000 (−1,100 to +4,400) | +2,600 (+300 to +6,200) |
| Bins made (a log and 100 ticks' work each) | 0 | 10 | 30 |
| Dead | 14.1 | 21.9 (+0.8 to +18) | 17.3 (−0.1 to +7.1) |
| Wealth, Year 9, thousands | 370 | 311 (−138 to +11) | 337 (−83 to +19) |
| **Six of those halls** | | | |
| Things stolen | 367 | 451 (+28 to +159) | 961 (+167 to +1,027) |
| Bins stolen, all six halls | 0 | 18 | 119 |
| Tiles of stockpile with something on them, Year 9 | 209 of 214 | 196 of 207 | 231 of 242 |
| Of them, with small goods lying loose | 32 | 13 | 13 |
| Tick, Year 9, ms | 5.4 | −0.1 (−0.4 to +0.2) | −0.3 (−0.7 to +0.1) |

An interval that holds zero shows nothing; it does not say that nothing changed.

- **Why bins do so little over the years.** Of 8,800 things that wait for room in Year 9 only 2,300 go into bins. 3,700 are seed and the like, which go into bags, and 1,800 are barrels and other containers, which go into nothing. In play-test 63's hall it is a little under half for bins and a third for bags.
- **Another stockpile does more than the plain rule.** 40 more tiles of Everything brought the idle from 31 to 20 in Year 11 and from 32 to 24 in Year 12 within the ten days. 40 tiles that may have bins brought them to 12 and 19, and with packing to 2 and 2.
- **It does not last by itself.** After 28 days the 40 tiles without bins are full and as many are idle as before. Packing alone, with no more tiles, kept it at 10 and 6 over the 28 days, against 29 and 31.

## The harm looked for

- **Wood and the carpenter: none seen.** Two to four bins in the first year, 64 in nine years at the most, 1 to 3 of every 1,000 things crafted. As many beds and barrels were made in Year 1.
- **Things locked up on their way: none seen.** A full bin was hardly ever being carried when looked at, and only empty bins are fetched. Building work short of its materials for a month or more was commoner (600 jobs before, 765 and 845 with bins, all halls together); that was not traced to the bins, nor cleared of them.
- **Theft: the real price.** A thief who takes a bin takes up to 30 stacks at once. It shows in both, by a quarter with the plain rule and two and a half times with packing. In these halls the large stockpile stands above ground by the gate, which is likely why; where the stolen bins stood was not looked at.
- **Deaths: more, not explained.** With the plain rule most of it is one hall (p3-2, 20 dead and 77); without it +3.4 (−0.2 to +7.0). More raids came too (48 a hall before, 54 and 55), which chance may also have done. In play-test 63's Year 11 hall more died over 28 days as well (2, 2 and 7): nobody was playing, so no alert was sounded, and hands that had been idle indoors were out when the enemy came.

## One spare empty at a time

The owner's wish of 12-27 is kept by the plain machinery for bins too: `requestContainers` (`src/systems/items/hauling.ts:1649`) treats barrels, bags and bins alike. For bins from the start these places would have to change:

| Where | What |
|---|---|
| `src/systems/items/stockpiles.ts:442`, `:398` to `:400`; `src/systems/items/stockpile-commands.ts:98` | The number at the start (`defaultBarrels`) and how it follows the filter and the tiles: the same for bins |
| `src/systems/items/stockpiles.ts:897` to `:903`; `src/systems/items/hauling.ts:1074` | Goods wait for ever for a wanted bin that nobody has made; for barrels alone they lie loose meanwhile. Without this every small thing in a young hall would stay where it fell |
| `src/systems/items/hauling.ts:1060`, in `bestFor` | An Everything stockpile takes empty bins as goods, as many as there are, beside the one it keeps: this breaks the owner's wish (four stood on one in the first try) and must be shut off |
| `docs/02-systems/13-items-and-storage.md`, Barrels by default | "Bags and bins start at 0" |

With these, no stockpile of play-test 63's hall had more than one empty bin whenever it was looked at (every second day). In the long halls it was one or two as a rule, and four at the most, when goods were used up out of several bins; barrels do the same today. The player's own order at the carpenter's is the other half: "keep 1" keeps one empty bin in the hall.

## Recommendation

1. **No bins from the start, for no size of hall.** A young hall has no need of them, and in an old one the number alone does nothing on a full stockpile.
2. **If bins are to help a full hall, build the packing**, for stockpiles the player himself has given bins. Today he follows the game's own advice ("give one some"), and on a full stockpile nothing comes of it. This is the finding worth a decision.
3. Before that is built, settle the theft: at the least the advice should name stockpiles indoors.

## What is uncertain

- The script lays few stockpiles and does not enlarge them as the hall grows, so more lies loose than a player might leave.
- One play-tester's hall at two times is one hall, not two.
- Bags from the start were not tried, though seed is the largest heap.
- A bin on every tile was tried only in an earlier form of the rule and only on the two saves; it did the same as a quarter.
- In one hall (p3-2) goods for the trade depot waited over a month for something in both arms (67 and 53 jobs). Not looked into; it should be before anything is built.

## Runs

Base: 52756220690, tree `67a18e944`. The arm is that game with the rule laid on it, so it does not hold the merges of 12-30; hauling did not change in them. With the rule off it played six of the base's halls to the same last hash, and a seventh in its first form.

| Run | What |
|---|---|
| 52811419449 | the long halls: 12 plain, 12 packed, 6 with the rule off beside them |
| 52811415260 | the two saves, 28 days, plain and packed |
| 52804917210 | the two saves as they are and with 40 more tiles; and the earlier form of the rule |
| 52804921107 | the check that the rule off is the base |
