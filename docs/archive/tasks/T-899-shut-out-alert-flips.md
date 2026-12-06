# T-899 — The shut-out alert is lifted and raised again every watch

**Closed:** 2026-12-05, in ca1ab15e.

**Source:** [T-895's work file](T-895-p4-2-chest-no-work-tile.md) (probe runs 47479117755 and 47480574352, `three-years-p4-2` at shift 0) · **Size:** S · **Needs:** — · **Status:** open

## Why

The three-year script lifts an alert that has shut every dwarf out of the halls (T-363; once the second line stands, nobody is in the walker region of the tile behind it) and "raises it again for a danger only once a dwarf has gone below ground". Its test for that in `checkFortressDefense` (`positions.some((p) => p.z < state.z && (!line || p.z <= state.hallZ))`) reads depth, not the line: a dwarf at `hallZ` in front of the line (the stair's foot), or in a part of the halls cut off from the tile behind the line, clears `shutOut` on the next watch. With a raid still on the map the alert is raised, the line locks, the dwarves are read as shut out, the alert is lifted, and so on every 20 ticks: on p4-2 at shift 0 (master `6dd351b2`) it flipped from tick 387,320 for days, each raise locking the line again and calling the squad.

## What to do

- Clear `shutOut` only once a dwarf is behind the line by place (not `inFrontOfLine`), so the alert stays down while everyone stays where they are.
- A unit test with the only dwarf at the stair's foot and a raid on the map: the alert is lifted once and stays lifted.

## Decisions

- **Behind the line by place, not by depth** (script: `checkFortressDefense`, the `shutOut` re-raise test). With the second line built, `shutOut` clears only for a dwarf at `z <= hallZ` that is not `inFrontOfLine`; at the hall level that leaves out the stair's foot alone (the shaft and the cave farm were already above `hallZ`). Without the line the test is as before (any dwarf below ground).
- **Not the walker label of the tile behind the line.** The shut-out test itself reads that label, but while the alert is down the line stands open, so the stair's foot shares the halls' label then; only a place test tells the two apart under calm.
- **A part of the halls cut off from the tile behind the line still counts as behind it.** That flip needs the halls split while the line is locked, which T-895 removed (nothing that stops a walker stands on the way round's corners); reading it under calm would need the line's locked pathing, and no timeline of the sweep reaches it now. Left as it is.
- Spec: `testing-strategy.md` § The long scenarios (the shut-out alert: raised again once a dwarf is behind the line by place). No game rule changed.

## Measurements

Base `t899-base` = master `04a781ae`; change `670914ad` (the final commit adds only this section).

| Run | What | Verdict |
|---|---|---|
| `t899-shut-out-stays-lifted.test.ts` | unit test | fails without the fix (the alert raised again at the first watch with the only dwarf at the stair's foot), passes with it |
| 47547452702 | base sweep (`04a781ae`) | success |
| 47547456183 | change sweep | success |
| `sweep:compare` | paired | **pass**: 0 of 80 timelines moved; deaths 0, living 0 |
| 47547459106 | defence_seeds | pass: 6.88 of 8 repel, 6.63 of 8 a soldier kills |
| 47547462280 | instrument | pass: pooled 13 / 8.5 / 9.63 / 151.25 / 9.13 / 0 / 0 / 0 |
| 47547493313 | CI | green, e2e: 47 passed |

No timeline moved: since T-895 the sweep's only witness (`three-years-p4-2` at shift 0) no longer has every dwarf in front of the line under a raid, so the change waits for a timeline that puts the last dwarf outside the halls at the stair's foot.
