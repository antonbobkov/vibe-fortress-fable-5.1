# T-1852 — Small words of the first year

**Closed:** 2026-12-28.

**Source:** [play-test 62](../../../reports/audits/2026-12-28-playtest-62.md), finding 5 · **Kind:** words · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen, and what I would do

1. **The harvest evening passes over the dead of the day.** Two died in the afternoon, ten steps from the fire, and the evening said "Good bramble berries". The midwinter feast says "Before anybody ate, they drank to Vali Coldvein and Asa Mossstone", and that was one of the best lines of the year. Give the harvest evening the same line for the dead since midwinter.
2. **"We lack: brimstone, salt, diamonds, platinum, flux stone"**, in a hall without one bar of metal. The line is meant to begin with iron and copper. `src/ui/sorties/wants.ts` counts anything made of a metal, so the two iron picks and the copper bolts of the wagon hide it in every new game. Count bars and ore.
3. **"It has come up at supper again. Shall the hall keep a harvest evening…"** was the first asking ever. "Again" from the second year on (`src/ui/voices-lines.ts`, `announce.harvest.offered`).
4. **"A new barrel"** among the wants of that evening is 22 drinks of a new kind. I ordered barrels. The panel has it right: "22 drinks of a new kind".
5. **[+] in the labour manager reads "priority up", and makes 5 into 6**, while 1 comes first. I put mining last by it. Say "sooner" and "later", as the Jobs panel does.
6. **A straw bed "waits for straw: order at a kitchen".** No kitchen makes straw. It comes with the first harvest of grain: say that.
7. **A plan of seven boxes to dig gives eleven lines** "no dwarf can reach it yet: open a side or a stair above", though the first box opens the way to the others. Ask when the plan has been left alone for a day.
8. **The seed field** of the new game says "[g] Generate" below, and types a g.
9. **"The river runs again"** on a map with no river, only the sea.
10. **Tips that come twice or late.** Research is explained on Spring 1, Spring 28 and Summer 1. The door and the alert on Spring 3, Spring 25 and Summer 26. The long walks to bed and to food are two tips. "Farms need soil" came on Autumn 1, to somebody with three farms. One each is enough, and none for what has been done.

## Done when

Each of the ten is mended or answered with a reason.

## How to reproduce

All in the main checkout's `out/t-playtest-62-saves/`: 1 `s16-au19-fire`; 2 `s25-sp1-y2`, [r]; 3 and 4 `s06-su10-wolves`, to Summer 15; 5 any, [l]; 6 `s01-sp7-carpenter-digs`, [o]; 7 `s00-sp3`; 9 `s24-wi27`. The log of the whole game is `log.txt` there.

## Decision

1. Mended. The harvest evening names the dead since the last midwinter feast. Both evenings name those too who still wait for their grave (10).
2. Mended. "We lack" counts bars and ore, no longer things made of a metal (27).
3. Mended. "Again" from the second time it is asked.
4. Mended. "A drink of a new kind".
5. Mended. [-] is "sooner (1 first)", [+] is "later", in the key line, the tip of a cell and the keymap.
6. Mended. A wait for straw says which harvests bring it, and that reeds and flax do as well where they do.
7. Mended. The row under the map says it at once, as before. The log says it once, for all the plans together, when nothing has been marked for a day and they are still out of reach (24 § Input model). A column with a ramp on top is still in the log at once: no other box mends that.
8. Mended. A key stands on its button only while it works: no `[r]` while the seed field has the keys, no `[g]` once a seed is typed, and "[Enter] done, then [g] generates" beside the field.
9. Mended. Without a river, "The ice breaks up."
10. Mended (24 § Hints). A tip shown stands for the others that say the same: research, the alert, the long walks. None is shown for a door already on Lock on alert, an alert already raised, or a farm, a depot, a drawbridge or a pallet already there or planned. The tip of Spring 3 speaks of the hall, the door and the squad only, and the one of day 20 no longer says what farms need.
