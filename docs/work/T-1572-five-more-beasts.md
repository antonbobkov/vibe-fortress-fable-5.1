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
- **Dawn troll: done** (row, aim `works`, manners nights and stone in `beast-nights.ts`, the heap and the statue as buildings of 14, outcome `dawn`, `troll_heartstone`, unit tests, arena at 4 visits a case).
- **Black hound: done** (row, aim `marked` in `beast-marked.ts`, the named dwarf in the warning, the panel and the reminders, hidden and spotted, `hound_pelt`, unit tests, arena at 4 visits a case).
- Next: merge T-1581's commit (no great beast faints of pain) from `t-depot-and-giant`, then the final arenas on Actions, screenshots, close.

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

The dawn troll:

- **By day it lies under a heap of boulders where it is**, and does not walk to its edge and back: at its pace the walk would have been most of the night. The heap is also the design's stack of stones, one a night, laid where it shuts no way and never at the gate.
- **It bleeds and faints of nothing** (`bloodless`). With flesh, pain felled it in four hours and the sunrise only finished it; now five in iron cannot kill it in a night and the sun can.
- **Speed 0.15**, not 0.105, so that a night is long enough for it to do something.
- **Three buildings a night.** Its heap cannot be taken off it by day: that would have been a free kill.
- **Killed in the dark it leaves its heartstone** as well, without the statue.

The black hound:

- **It names the best hunter**, else the dwarf longest in the hall. The game keeps no count of wild animals killed.
- **It is gone by day where it stands** and back there at dusk, and does not walk to its edge and back.
- **Running water does not stop it.** Every shut door does, any night, and that is the whole of its warning.
- **The player is told again** three hours before each dusk, and at once, with a pause, when its dwarf is where it can come at them.
- **Armor 8**, not 2. Its pelt is a trophy (400 ☼); no cloak is sewn of it.
