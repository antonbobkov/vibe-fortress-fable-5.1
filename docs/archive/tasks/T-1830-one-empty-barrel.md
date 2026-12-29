# T-1830 A stockpile keeps one empty barrel, not many

**Closed:** 2026-12-27.

**Source:** the owner, 2026-12-27: "For stockpiles: don't put too many empty barrels. Just one extra empty barrel at a time. I.e. if stockpile has enough stuff to fill out 5 barrels, have 6 barrels total: only one extra empty one".

Today a stockpile fetches as many barrels as its wanted number says (`StockpileStore.defaultBarrels`, `requestContainers` in `src/systems/items/hauling.ts`), full or not.

## Done when

A stockpile has as many barrels as its goods fill, and one empty one; the wanted number is the most it may have.

## Decision

- The wanted number (`containersWanted`) is the most a stockpile may have. It fetches a container for goods that wait and find no room, and keeps one more empty. Barrels (a pot counts), bags and bins run on the same code.
- Another stockpile may take the empties beyond that one, never the last. A stockpile that takes empty barrels as goods now gives them to one that needs them; before, they were shut in there.
- Spares go to a stockpile that takes them as goods once a day, not at once, so that a barrel emptied and filled by turns makes one trip a day at the most. Without such a stockpile they stay where they stand.
- Food waits for a barrel that is coming, rather than lie loose on a stockpile farther off.

## Measured

The three-year script on six seeds (18 hall-years a side; before: measure.yml 52174657533, after: 52188836069): empties standing in stockpiles 3.5 to 1.4 a hall on average; food rotted 64,520 to 63,245; drink made 21,960 to 24,920; waits of a still for a barrel 592 to 594; hauls of goods asked for 95,755 to 83,557 and done, all hauls, 39,106 to 46,012; hauls of empty containers 2,152 to 2,615; deaths 84 to 95 (after: killed, bled out and one burnt, none of hunger or thirst). No need reached its worst on either side. An earlier version of the rule (52174660415) gave 108 deaths and the same picture otherwise; six seeds do not tell 84 from 95.

Two played saves of play-tests 60 and 61, left alone for 56 days: empties 13.0 to 4.6, food rotted 694 to 530, drink made 780 to 720, stills' waits 0 to 2, deaths 9 to 11 (wounds).
