# The slow ticks: single ticks of 25 to 90 ms on large saves

**Date:** 2026-12-27 · **Tasks:** [T-1797](../../docs/archive/tasks/T-1797-archers-look-for-a-clear-shot-every-tick.md), [T-1752](../../docs/archive/tasks/T-1752-saves-name-those-who-left.md) (measured, left open) · **Tool:** `test/perf/slow-ticks.ts` (its head comment says how to run it) · sweep: skipped (light-testing week)

Eleven saves of seven play-tests, 3,000 ticks each, three passes over the same ticks. A tick counts by its **quickest** pass, so what is listed is slow every time; noise and a cold start fall out. Base (`t-batch-next` with `t-corners-and-dung`) and new code were run one after the other, save by save, on a shared machine.

## Before and after

| Save | What it is | Ticks over 25 ms | Over 50 ms | Longest, ms | Average, ms |
|---|---|---|---|---|---|
| `c16-sp19y8-siege` | siege, Year 8, 88 dwarves, 89 hostiles | 94 → 5 | 26 → 1 | 67.9 → 52.8 | 7.91 → 6.98 |
| `c18-au7y8` | Year 8, 95 dwarves | 50 → 1 | 1 → 0 | 59.6 → 42.5 | 4.12 → 3.76 |
| `c22-sp7y9` | Year 9, 105 dwarves | 26 → 2 | 13 → 0 | 60.1 → 40.2 | 5.16 → 4.74 |
| `c02-su8y6-flood` | Year 6, a flood, a caravan leaves | 1 → 1 | 1 → 0 | 90.7 → 37.0 | 2.89 → 2.89 |
| `b33-wi1y5` | peaceful, Year 5, 73 dwarves | 1 → 1 | 0 → 0 | 25.5 → 25.1 | 2.56 → 2.44 |
| `B2-pursue-half` | siege, Hearth alert, 49 dwarves | 2 → 1 | 0 → 0 | 34.7 → 28.3 | 2.38 → 2.32 |
| `A20-room-with-a-view` | magma, 30 dwarves | 1 → 1 | 0 → 0 | 33.7 → 35.0 | 1.54 → 1.53 |
| `p20-after-fall` | water at work, 23 dwarves | 2 → 2 | 0 → 0 | 26.1 → 26.9 | 1.64 → 1.68 |
| `b06-wi`, `b13-sp20-burying`, `H6-drakecomes` | small halls | 0 → 0 | 0 → 0 | 18.3, 16.8, 17.3 → 17.7, 17.5, 8.9 | 0.9 to 1.6, the same |

Differences of a millisecond or two are noise.

## What they were, and what was mended

| Cause | How often | Before | After |
|---|---|---|---|
| 16: every soldier looked over the whole kit when any item was made (`ItemCreated`), and at the new day | some 25 to 50 times in 3,000 ticks, more in a siege | 37 to 44 ms in Years 8 and 9 | some 2 ms; 4 to 7 in a siege |
| 20: a caravan leaves; each beast and guard, and each of hundreds of goods destroyed, was looked for in everything | once a caravan | 90.7 ms | 37.0 ms |
| 17: a waiting dressing in a raid walked the whole hall twice for each patient | each tick for some 60 ticks of `c16` | 8 to 10 ms | at most one walk a patient (see below) |
| 16: held archers gathered the foes anew at each step they weighed (T-1797) | each tick of a siege with waiting archers | 4.8 ms of a tick | 2.6 ms (profile on a busy machine) |

## How it was shown to be the same game

The world hash of every tick, base against new: all eleven saves, 1,300 ticks each (2,800 for `c02`, `c16` and `c18`, over the caravan's leaving), and again 1,200 ticks each saved and loaded at tick 600. All 22 runs are identical. One line changed after that for lint (`Array.from` in 15's init); `c02` over 2,800 ticks and `c16` with the reload were run again with it, identical. After the merge of `t-corners-2` (no blow past a closed corner) the merged tree was compared with that newer `t-batch-next`: `B2-pursue-half`, the archers' save, 300 ticks plain and saved and loaded at 150, and `c16` 300 ticks, all identical; the times above are from before that merge. No golden changed. What the kit pass remembers has its list of what can change it at `KitShelf`; `test/unit/combat/slow-ticks.test.ts` fails when the tool memo is not let go (tried).

## What is still uneven

- **The first hour after loading a save of an older build**: 40 to 53 ms once (03's cavern ways and pale ground). The answers are then in the save: `c18` saved again after 100 ticks and loaded has nothing over 19 ms.
- **A caravan leaving**: 37 ms once. Hundreds of items are destroyed in one tick; to spread that would move world hashes.
- **Pathfinding at its node budget**: 17 ms of a tick when many ask at once (`c16` +218, `B2` +154). That is the budget's own size.
- **A new day**: 25 ms in `b33`: 10 takes 8.6, 27 5 (once a session), 18 3.6, 03 2.7.
- **Siege ticks of 16 to 25 ms** (`c16`: 253 → 161 ticks): 16 at 8 to 10 ms, and 11 at 9 to 10 while a patient walled in by foes waits for a dressing: that no way exists takes a walk over the whole hall to know.
- **Falling water**: 26 ms twice in `p20`, 04's own work on the tiles changed.

## Loading and saving

Median of three runs of five passes, base and new in alternation:

| | `c22` (Year 9) | `c18` (Year 8) |
|---|---|---|
| load, first in a fresh process | 633 → 639 ms | 610 → 613 ms |
| load, later | 361 → 363 ms | 335 → 333 ms |
| save | 256 → 255 ms (942 KB) | 230 → 233 ms (908 KB) |
| first 20 ticks (a second at normal speed) | 289 → 246 ms | 201 → 162 ms |
| the same, fresh process | 483 → 423 ms | 369 → 321 ms |

The very first tick is some 25 ms.

## T-1752

Left open. The ids of those who are gone are 2,538 of 990,023 bytes in the Year 9 save, a quarter of a percent, and to drop them would move world hashes.

## Not checked

Browser frames (all times are plain Node); halls beyond Year 9; other event days (a wedding, a siege's arrival) than those in these ticks.
