# T-1704 — Small lines of a first year

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 10 · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen, and what to do

1. **Our raids: "We lack: brimstone, diamonds, rubies, sapphires, platinum"**, to a hall of ten without iron, cloth or beds. Rare goods come first and fill all five places (`hallWants`). Name iron, copper and cloth first when there is none.
2. **"Jobs are blocked: no path. Check for doors, water and undug rock."** The Jobs panel says "Nothing is stuck", and is right: it was three hunts. The hint should leave out hunts, whose animal moves by itself (`HintEngine.noPath`).
3. **Labors:** a grey bar means on, without skill. I took it for off, and thought that nobody did anything. A legend of one line. The column heads AnC, AnT, Bre, But, Car want their full name under the pointer.
4. **Working out arms burns the bars bought for arms.** "Work out Mail and shield" took two of my five iron bars before the helmets were made. The cost ("a trial uses 1 bar") stands in Orders, but only after the order. Say it in the line that confirms, as the smelter's does ("Takes about 7 ores; 0 in stock").
5. **Puppies:** two dogs became five in a summer, and the log said nothing. The first litter of a hall is news.
6. **An animal that starves in its crate** is told now (mended here), but leaves no body, and the alert came once, ten days before.
7. **"60 plants, none brewable"** beside "food 75". The crop list says which plants brew; the shrubs and the wagon's goods do not. Say it on the still: "Turnips and cabbages do not brew; barley, dimcaps and berries do."
8. **Lines cut at the edge:** "The hall works out the c»", "are kept to bandage wou»", and the carvings, the best lines of the year: "carved Ingolf Ashpick on the floor besid»". The pointer's row could take two.
9. **Nothing says that carvings can be read.** A click on a carved floor opens the zone. The first carving could say "[k] reads it."
10. **"6 left out: 6 not soil"**, for a farm plot over trees. They stand on soil. "6 under trees".
11. **The Thane's wish for 20 fine meals** came to a hall with 26 food for 24 dwarves. Not while food is low.
12. **Threats names rams, sappers, powder crews, catapults and rockgnaws on Day 4.** Play-test 42 said so too. One line, "Sieges from Spring, Year 3", until the year before.
13. **The first wish is the same in every hall:** a fine table and chair. The second was too: a grander hearth hall.

## How to reproduce

`a5-wi12-feast` for 1; `b2-sp28` for 4; `a6-sp1y2` for 11, all in `out/t-playtest-48-saves/`. The others are seen in any new hall.

## Done when

Each reads true in the case named, or is dropped with a line why.

## Decision

1. Iron, copper and cloth first, each while there is none; still five in all.
2. Hunts are left out of the hint, in the Jobs panel's clock too.
3. The labor manager's last row is the legend while it has nothing to tell. The quick grid's heads had their full name under the pointer already (status row 2).
4. The line that confirms a study always says what it takes and what is in stock.
5. A hint, once in a hall: "The hall's first young: 3 dogs. …". No line for the later ones.
6. The body lies where the crate does, the crate is empty again, and the alert comes a second time three days before the death.
7. The still names the plants in stock that do not brew, then three that do.
8. A long line for the tile under the pointer takes both rows, while the upper one has only the panels' keys. The log's strip is left as it is: a hint has the rows that are free there, the pointer on it reads all of it, and so does the log.
9. A hint at the first carving.
10. "6 under trees", and shrubs by their name.
11. No wish for fine meals under three food for each dwarf in stock.
12. Each breaker is named from the year before it can come. Sieges and the rest keep their one line.
13. A smooth hearth hall, which takes only a mason, may be wished for in any season; it was a winter's wish alone. The first wish is now one of three. The table and chair stay: it is a good wish.
