# T-884 — Sappers come in at the gate's foot, in front of the second line

**Closed:** 2026-12-04, in b1a8b195.

**Source:** [T-873's work file](T-873-breakers-p4-six-year-cost.md), the six-year probe's traces of `three-years-p4-4` at peril 4 (runs 47058037670 and 47092819711) · **Size:** M · **Needs:** — · **Status:** open

## Why

At peril 4 every raid from Year 3 brings sappers, and on `three-years-p4-4` their tunnels all start on the open ground within two tiles of the gate and come in one or two levels down beside the stair shaft: into the coal drifts and the cave farm off it, in front of the second line. The script's soil lining (T-835, `keepSoilLined`) digs and walls the soil beside the cave farm and the shaft and paves the ground over the farm, but never the gate's own ground (within two tiles), and not the soil beside the drifts. On day 381 (master `9dddc3b5`'s timeline) the squad, posted at the gatehouse stair for the raid, met the Gloam coming out of the tunnel in the shaft; those who fled went out through the tunnel and were cut down on the surface (18 dead with an ambush that sprang at the same time). Days 273 and 332 on master `d99ec031` are the same way in (14 and 15 dead).

## What to do

- Trace which tiles the tunnels cross on `three-years-p4-4` (days 273, 332 and 393 on master `d99ec031`, the probe's `T873_DUMP`).
- Have the script answer as a player who has read "with sappers" would: pave or wall the ground the tunnels start from (keeping the gate's wall and door tiles and the tiles outside its doors free, where they are put back after a breach), and line the soil beside every dug tile between the gate and the second line, not only the cave farm's.
- When a tunnel is heard heading in front of the second line, pull the squad behind the line before it breaks through, instead of leaving it at the gatehouse stair.
- Measure with a paired sweep and the six-year probe at peril 4.

## What the trace found

The six-year probe (`test/perf/t827_six_year_probe.test.ts`) now watches `TunnelClose` as well (a tunnel one or two tiles long is first heard close, so `TunnelHeard` never comes) and logs each tunnel's whole route, the squads' places and the second line's doors (`T884Tunnel`). Base `9eb165b9` plays `three-years-p4-4` as master `d99ec031` did (run 47246456032; deaths on days 273 and 332 as in T-873's run 47092819711).

- **Every tunnel was one tile of digging.** Day 273: a stair cut down from the open ground at (0,−3) relative to the gate's stair into the soil one level down, then into the cave strip at (1,−3,−1). Day 332: the same a row north, into (1,−4,−1). Day 393 (a siege): from (2,−5) into the strip at (2,−4,−1). The strips are `checkCaveStrips`' strips dug north and south of the cave farm before the lining began; the lining (`keepSoilLined`) looked only round `caveTiles1`, `caveTiles2` and the shaft, so the soil beside the strips stood natural. On master `9dddc3b5`'s timeline (T-873's run 47058037670) the day-381 tunnel came two levels down into a coal drift beside the shaft at (−2,0,−2), and later ones came up from the second level under the farm.
- **The squad went to the mouth in front of the line.** At each `TunnelClose` the squad stood at the gatehouse stair and the second line's doors were `lock_on_alert` but not yet locked: the script's let-in under the warning (T-835) had set them open and back, and 14 restarts a door's alert grace on `SetDoorMode`, so the line waited up to `ALERT_LOCK_GRACE_TICKS` for a civilian outside it. The script judged a heard tunnel's mouth "behind the line" by its walker region, which was the halls' while the line stood unlocked, so it stationed the squad at the mouth in the strip (days 273 and 332) or the drift (day 381). The line then locked with the squad in front of it, the raid came out of the tunnel among them, and those who fled went out through the tunnel to the raid on the surface: 4 of day 273's 13 dead and 4 of day 332's 5 (the rest of day 273's were the dwarves stranded outside under the warning, T-883). Day 393's siege killed its one soldier at the mouth so.
- **No rule did other than it says.** The sapper digs soil only and cuts a stair only from a natural floor, as 18 says; the door's grace is 14's and 19's. The gaps were the script's.

## Decisions made in the work

- **The script, not a rule.** Each gap is a player's answer the script did not give, so the script changes and no rule does.
- **The lining takes every dug tile in front of the second line on the two levels below the surface**, found from the shaft by the four sides (the farm, its strips, the coal drifts), with the lining's own tiles and the sappers' tunnels as its edge, so it never spreads from the tiles it dug itself. The soil beside them is dug and walled as before.
- **It paves the gate's own ground over soil** (within two tiles of the stair) **but for the gate's walls, doors and stair and the tiles outside its two doors**, which are put back after a breach and where the watch and a sally stand, **and the ground over a dug tile two levels down with soil between**, where a tunnel's stair cut from the ground would go down through the soil into it. The soil under the farm is still left (T-835's reasoning: such a tunnel is longer, and heard).
- **A heard tunnel's mouth is in front of the line by where it lies** (the gatehouse stair, the shaft's levels above the halls under a roof, or the stair's foot), not by its walker region. Such a tunnel is waited for behind the line, as T-824 meant.
- **The line opens to let the squad in** while such a tunnel is still being dug and no hostile is in front of the line (the squad at the gatehouse stair, and anybody else in front), as it opens for dwarves under a warning.
- **With nobody left to let in, the line is locked outright** (`locked`, not `lock_on_alert`) while the tunnel's party is on the map, and set back to lock on the alert when it is gone. The change's first probe (run 47247773063) showed why: the line, opened for the squad and set back to lock on the alert, waited its grace again and stood unlocked when the tunnel broke into the coal drift on day 273, and the raid's captain walked into the halls and killed seven.
- **A tunnel that is all stairs is walled off beside its mouth.** Cut down from the ground through the soil into a coal drift two levels down, it has no floor a wall goes on (a wall goes on a floor or open ground), so `keepTunnelsWalled` failed and the raid of day 332 came in by it (the change's second probe, run 47308738201: 23 dead). The floors beside its mouth on the mouth's level are walled instead (cutting the drift beyond it off, a cost a player pays too). A tunnel that still could not be walled is recorded as not sealed and locks the line outright under any later threat.
- **The probe's trace stays**, run only with `T827_PROBE=1`.

## Measurements

- **Six-year probe, `three-years-p4-4` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `9eb165b9` + probe trace (47246456032) | 0 / 17 | 5 / 26 | 27 / 19 | 18 / 1 | 1 / 0 | 0 / 0 |
  | First change `85aaeb1d` (47247773063) | 0 / 17 | 7 / 24 | 23 / 22 | 21 / 1 | 8 / 0 | 0 / 0 |
  | Second `2df5e3bf` (47308738201) | 0 / 17 | 7 / 24 | 29 / 11 | 11 / 0 | 0 / 0 | 0 / 0 |
  | Final `b1a8b195` (47349543861) | 0 / 17 | 7 / 24 | 2 / 44 | 8 / 54 | 11 / 61 | 73 / 0 |

  At the final commit the tunnels of days 273 (into the coal drift, all stairs) and 393 (a siege's, into a cave strip) broke through with the squad behind a locked line and killed nobody; both were walled (days 276 and 397). The Year-6 deaths are 69 dwarves dead of hunger on days 634 to 637, the food of a fortress of seventy run out: a follow-up ([T-889](../../work/T-889-year-six-food-at-seventy.md)).
- **Paired sweep**: change 47349549796 (`b1a8b195`) against base 47245514886 (`t884-base` at `9eb165b9`): **pass**. Deaths 170 → 169.5, **−0.5** (± 16.24, −0.03 noises); living 1053.25 → 1047.5, **−5.75** (± 23.06, −0.25 noises); deaths rose in 8 seed-shifts and fell in 11 (−0.69 noises); 25 of 80 timelines moved (22 of 24 at peril 4, 3 at peril 2 with no death moved, none at peril 0). Largest movers: `p4-2` shift 50 (+30) and shift 0 (+25), `p4-5` shift 150 (+22), `p4-3` shift 100 (−20). Nothing at 1.5 noises, so no trace is owed. In both sweeps the seed job `sweep (p4-5, 50)` fails master's own T-176 invariants (T-879).
- **Defence**, 8 seeds (run 47349555303, its `defence-verdict` job): pass, 6.50 of 8 raids turned back and 6.63 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47349560214): pass, pooled median 13, worst 9.63, sum of the living 151.88, wildlife-free 9.38; no bound exceeded.
- **CI** (run 47349564425 at `b1a8b195`): pass, e2e 47 passed.
