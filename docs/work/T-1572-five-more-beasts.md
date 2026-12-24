# T-1572 — Five more great beasts: rime wyrm, roc, dawn troll, black hound, old root

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** L · **Needs:** T-1571 · **Status:** open

Part of [T-1564](T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 5. Each is a row and one small rule, with its arena (§ 3.6). The black hound is the one beast that may take a dwarf, named three nights ahead.

## Done when

Each arena is run and its figures are here.

## Progress

- **Roc: done** (row, aim `herd`, `manner` dives, `roc_feather`, lines, unit tests, arena at 6 visits a case). 
- **Old root: done** (row, aim `wood`, `breaks`, manners sows and catches, Damage taken, `heartwood`, Wildwood −5, unit tests, arena at 4 visits a case).
- **Rime wyrm: done** (row, aim `water`, manner chills, 05's `ColdMoved`, the effect `numb`, `rime_heart`, unit tests, arena at 10 visits a case).
- Next: dawn troll, black hound.

## Departures from the design

The roc:

- **Armor 6 and flee 35**, not 3 and 40, as T-1571 found: armor is what makes one tough.
- **It eats a wild grazer only on a day no pastured animal is there**, so a herd under a roof is safe and the visit still ends.

Old root:

- **Ten logs a day and twenty in all**; it takes only logs, not planks or furniture.
- **Alight for 200 ticks a time**, not until it dies: one burning bolt would have been the whole fight.
- **Its saplings are of the region's own trees**, chosen by the tile so that no stream is drawn.
- Its breaking is a column of its own (`breaks`), which the dawn troll shares.

The rime wyrm:

- **It comes in autumn, winter and spring**, not winter alone: its biomes are frozen all winter, so a cold that freezes water would have shown nothing.
- **Its cold numbs and slows whoever stands in it**, and its breath has no slow of its own. A slower walk alone changed no fight; a longer wait between blows did.
- **It puts no fires out.** Fire is the answer to it instead: it takes the cold off those beside it and does it double harm.
- **Its heart is a trophy** (500 ☼). It cools no room.
- Armor 11 and flee 25.
