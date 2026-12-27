# T-1806 — The far deep is out of the hall's reach

**Closed:** 2026-12-27.

**Source:** [play-test 59](../../../reports/audits/2026-12-27-playtest-59.md), finding 1 · **Kind:** fault · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** done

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

## Decision

**A second search, guided by the regions.** At its limit the request begins again with a guess that knows the stairs: a shortest way over the chunk components that the connectivity labels already keep (22 § Far walks). Measured from the hearth of `d07`, `d13` and `c16-sp19y8-siege`, to the places the search needed more than 8000 tiles for:

| | Tiles opened, middle | Most | The way |
|---|---|---|---|
| as it was, without a limit | 9,600 to 10,500 | 13,025 | the shortest |
| from both ends at once | 7,800 to 7,900 | 11,110 | the shortest |
| by stages, to the nearest place found | 8,000 a stage | | 1.7 to 1.9 times as long; 8 places of 180 never reached, in circles |
| **over the regions first** | **610 to 770** | **1,324** | at most 2.9 percent longer |

A higher limit alone would have done for these maps (all are 96 × 96 × 48) at 9,000 to 13,000 tiles a walk, and 16,000 for one that is hopeless. Stages were the play-test's pick and are the worst of the four: the nearest place by the straight line is a gallery over the deep with no stair in it.

- The first search is left as it is, so every walk that was found is found the same, and no other world's hash moves.
- One who finds no way does not ask again for two hours (22 § Far walks): soldiers asked at every tick, and `d06-au14` opened 12 million tiles in a day for them.
- A soldier on duty far from the hall does not climb home for company, comfort or joy (10 § Behavior selection, step 5). The search alone brought 6 of the 11 of two squads of `d07` to (16,31,z10) in three days: they turned back on the way for a talk. Now 10 come, eight of them there at once after two days. The way is still 17 hours.
- Idea 3 needs nothing: the far shore is within the hall's reach now.

## Done when

- From `d07-au21-at-the-crossing`, squads at home stationed at (16,31,z10) arrive there.
- From `d13-yes`, somebody of the hall digs the deepsilver without a squad being sent ahead.
- A single tick on those saves is not longer than before, or the cost is written down.

## How to reproduce

In the main checkout's `out/t-playtest-59-saves/`: `d06-au14` (station The Deep Watchers at (35,91,z4), and look at them in the hearth hall a day later), `d07-au21-at-the-crossing`, `d13-yes`.

**Raiders.** They have the second search too. In the saves measured none of theirs needed it. One rule had to be narrowed for them: only the very tile that failed is refused for `FAR_RETRY_TICKS`, not the tiles beside it, because a raid that finds no way onto its goal asks for the ground before it (the captain of T-1562's test stood 100 ticks at the edge of the map). A tile the mover may not enter, such as a door shut to it, gets no second search.
