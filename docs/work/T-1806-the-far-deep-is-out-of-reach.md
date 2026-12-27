# T-1806 — The far deep is out of the hall's reach

**Source:** [play-test 59](../../reports/audits/2026-12-27-playtest-59.md), finding 1 · **Kind:** fault · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Boarvault, Year 9, a hall at z32 with its stair down to cavern 3 at z4.

- A dwarf said where cavern 2 goes on, and what would reach it. The floors were laid. Two squads were stationed on the far shore and stood in the hearth hall for days. The Military panel said "5 on the way".
- A tunnel out of cavern 3 grew for thirty tiles. Then nobody came any more, with 28 dwarves idle, and the tile said "no path".
- Deepsilver was seen at (43,93,z5). Nobody came to dig it, with 48 idle.

## Cause

One walk may open 8000 tiles (`PATH_NODE_LIMIT`, `src/core/path-constants.ts`; 22 calls the number unmeasured). Asked of the pathfinder in these saves:

| From the hearth to | Steps | Tiles opened | |
|---|---|---|---|
| the last floor of the crossing, (11,37,z10) | 125 | 7762 | ready |
| the first ground across, (14,31,z10) | | 8000 | `too_far` |
| the tunnel at (24,60,z4) | 127 | 6706 | ready |
| the tunnel at (24,73,z4), 13 tiles on | | 8000 | `too_far` |

From the foot of the stair, the same places take 300 to 5400. So it is not the length of the way but the open ground of the halls and caverns on it. `too_far` is then treated as `unreachable`: the job waits half a day (`FAILED_WALK_RETRY_TICKS`) and is tried again from the hall. For a soldier the state is only "not near his post", which reads "on the way" (`src/ui/panels/military.ts`, the last line of the member's state).

## What to do

1. **They get there.** Where the labels say that a way exists, `too_far` must not be the end. My pick: walk by stages. The search already gives the nearest tile it opened (`nearest`); go there and ask again. A higher limit is simpler, and costs a long tick on large maps: measure it with T-1797's saves first.
2. **They say so.** Until then the tile, the Jobs line and the squad tell the truth: "Too far to find a way from the hall", and not "no path" or "on the way".
3. The far shore's word is only given for a crossing that the hall can use.

## Done when

- From `d07-au21-at-the-crossing`, squads at home stationed at (16,31,z10) arrive there.
- From `d13-yes`, somebody of the hall digs the deepsilver without a squad being sent ahead.
- A single tick on those saves is not longer than before, or the cost is written down.

## How to reproduce

In the main checkout's `out/t-playtest-59-saves/`: `d06-au14` (station The Deep Watchers at (35,91,z4), and look at them in the hearth hall a day later), `d07-au21-at-the-crossing`, `d13-yes`.
