# T-1572 — Five more great beasts: rime wyrm, roc, dawn troll, black hound, old root

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** L · **Needs:** T-1571 · **Status:** done

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 5. Each is a row and one small rule, with its arena (§ 3.6). The black hound is the one beast that may take a dwarf, named three nights ahead.

## Done when

Each arena is run and its figures are here.

## Decision

All five are built. The rules are in [18](../../02-systems/18-threats-monsters-and-raids.md) § Great beasts, the rows in [creatures.md](../../03-content/creatures.md) § Great beasts, the heap and the statue in [14](../../02-systems/14-buildings-and-rooms.md). Code: `threats/beasts.ts`, `beast-aims.ts`, `beast-nights.ts` (dusk, dawn, the stone) and `beast-marked.ts` (the hound's dwarf).

What answers each, other than more soldiers: the roc, a roof over the herd, or crossbows; old root, logs brought under a roof, or fire; the rime wyrm, fire; the dawn troll, the sunrise; the black hound, one dwarf behind a shut door.

### Measured

`test/perf/t1572_beasts.test.ts`, 24 visits a case, on T-1581's rule that no great beast faints of pain; GitHub runs 51691609883 (roc), 51691613160 (old root), 51691616271 (rime wyrm) and 51691619515 (dawn troll, black hound). The whole squad table stands in 18 § Great beasts.

| Case | Roc | Old root | Rime wyrm | Dawn troll | Black hound |
|---|---|---|---|---|---|
| let be, door shut | sated 24, day 4, 4 animals | sated 24, day 2, 20 logs | left 24 | left 24 | left 24, its dwarf alive in all |
| hurt, doors broken | none | none | none | none | none |
| let be, no door at all | nobody hurt | nobody hurt | nobody hurt | nobody hurt | sated 24, 1 dead in each |
| five in iron, level 2 | driven off 24; 2.2 dead | slain 23, sated 1; 2.6 dead | driven off 24; 2.0 dead | dawn 24; 2.0 dead | slain 24; 2.0 dead |
| the same, with its answer | not run | fire: slain 24; 2.0 dead | fire: slain 24; 1.1 dead | out at two in the morning: dawn 24; 1.0 dead | the shut door, above |
| five in iron, level 8 | slain 9, driven off 15; 1.2 | slain 24; 1.1 | slain 2, driven off 22; 1.0 | dawn 24; 1.2 | slain 24; 1.2 |
| five in steel, level 10 | slain 21, driven off 3; 0.7 | slain 24; 0.6 | slain 17, driven off 7; 0.4 | slain 17, dawn 7; 0.8 | slain 24; 0.3 |

**Against the hill giant.** T-1581 made him harder while this was built, and his own figures are not settled. Eight local visits with its first numbers gave him 2.0, 1.4 and 0.5 dead against the three squads above. So the five stand level with him, not above him: the wyrm and the hound are a little under him against skilled squads. Against five in iron the five lie close together (2.0 to 2.6); what sets them apart is what each does and what answers it, and how steel fares (0.3 to 0.8). If his numbers move, `flee` (roc, rime wyrm) and `armor` are the two to turn.

## Departures from the design

The roc:

- **Armor 10 and flee 65**, not 3 and 40: `flee` is a percent of blood since T-1581, and one of 40 or less never turns a beast.
- **It eats a wild grazer only on a day no pastured animal is there**, so a herd under a roof is safe and the visit still ends.

Old root:

- **Ten logs a day and twenty in all**; it takes only logs, not planks or furniture.
- **Alight for 200 ticks a time**, not until it dies: one burning bolt would have been the whole fight.
- **Its saplings are of the region's own trees**, chosen by the tile so that no stream is drawn.
- **Armor 8**: at 10, once no pain felled it, five in iron lost 2.8 (four visits only).
- Its breaking is a column of its own (`breaks`), which the dawn troll shares.

The rime wyrm:

- **It comes in autumn, winter and spring**, not winter alone: its biomes are frozen all winter, so a cold that freezes water would have shown nothing.
- **Its cold numbs and slows whoever stands in it**, and its breath has no slow of its own. A slower walk alone changed no fight; a longer wait between blows did.
- **It puts no fires out.** Fire is the answer to it instead: it takes the cold off those beside it and does it double harm.
- **Its heart is a trophy** (500 ☼). It cools no room.
- Armor 11 and flee 65, for the roc's reason.

The dawn troll:

- **By day it lies under a heap of boulders where it is**, and does not walk to its edge and back: at its pace the walk would have been most of the night. The heap is also the design's stack of stones, one a night, laid where it shuts no way and never at the gate.
- **It bleeds and faints of nothing** (`bloodless`). With flesh, pain felled it in four hours and the sunrise only finished it (before T-1581); now five in iron cannot kill it in a night and the sun can.
- **Speed 0.15**, not 0.105, so that a night is long enough for it to do something.
- **Three buildings a night.** Its heap cannot be taken off it by day: that would have been a free kill.
- **Killed in the dark it leaves its heartstone** as well, without the statue.

The black hound:

- **It names the best hunter**, else the dwarf longest in the hall. The game keeps no count of wild animals killed.
- **It is gone by day where it stands** and back there at dusk, and does not walk to its edge and back.
- **Running water does not stop it.** Every shut door does, any night, and that is the whole of its warning.
- **The player is told again** three hours before each dusk, and at once, with a pause, when its dwarf is where it can come at them.
- **Armor 8**, not 2. Its pelt is a trophy (400 ☼); no cloak is sewn of it.

Beside them: T-1581's test struck only the arms, and four such blows destroy a wing and its pain with it; it now strikes all four limbs.

### Not checked

- No sweep, no full suites, no CI run. How often each comes in a real game, with eight in the draw, is not measured.
- A roc fought with a roof over the herd, and a hall that keeps its named dwarf in by hand rather than by one shut door.
- The new constants' values, marked *unmeasured* in 18.
