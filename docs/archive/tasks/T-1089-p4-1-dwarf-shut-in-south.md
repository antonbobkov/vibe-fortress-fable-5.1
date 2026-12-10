# T-1089 — A dwarf of `three-years-p4-1` starves shut in at (19, 40, 31) in Year 3

**Closed:** 2026-12-10, in a3d80e7b.

**Source:** [T-1076's work file](T-1076-stills-run-dry-year-three.md), its probes of `three-years-p4-1` at shift 0 (`t982_need_probe.test.ts`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On three timelines of `three-years-p4-1` at shift 0 one dwarf dies of `starvation` standing at (19, 40, 31), in a walker region of its own with no drink or food in it, idle ("No job"), hunger 100, its last target (25, 2, 32) unreachable:

- base `t1076-base` (`ec1de255`), run 48546286645: dwarf #419431056 on day 302;
- T-1076's first try, run 48546078866: #16777281 on day 301;
- T-1076's change, run 48550562882: #16777281 on day 282.

The same tile on timelines that otherwise differ (48 to 70 dwarves) suggests the script walls or digs something that shuts a dwarf in there, at the south of the map, at z 31, rather than chance.

## What to do

- Probe `three-years-p4-1` shift 0 with `T982_BOX` around (19, 40, 31) (say x 14..24, y 35..45, z 30..32) and `T982_DUMP` on the day before the death, to see what closed the region and when, and what the dwarf was doing when it was shut in.
- Fix what shut it in as T-982 did for the tomb and the tunnel walls (no wall or build that parts a dwarf from the halls), with a unit test that fails without it; script only unless a game rule is at fault.

## What the probes found

`t982_need_probe.test.ts` on `t1089-base` (= master `ae2d4505`), `three-years-p4-1` at shift 0, window days 230 to 336, `T982_BOX=10,28,32,48,29,33`, dumps on days 150 to 300 (run 48598251485): dwarf #16777281 starved at (19, 40, 31) on day 282, the timeline of T-1076's change.

- **The cistern's breach shut in the miner who made it.** On this map the brook runs in a cut across the southern lowland (z 31, its water at z 30), and the cistern was planned on its east bank: the bank P at (20, 41), the feed shaft S at (20, 40), the feed stair T at (21, 40) (`cistern-well.ts`). The shaft was channelled from day 203, the stair cut by day 210. On day 259 (t310574) the breach channelled P at z 31.
- (19, 40, 31) is a floor with the brook to its west and south, the open shaft to its east and three trees to its north, so its only way out was P itself. A channel's miner steps off onto the first walkable 8-neighbour in tile order (03 § Digging as a job), and that was (19, 40, 31), not the stair (21, 40, 31), the next one.
- From day 261 the dwarf stood there in a walker region of its own ("No job", its target the wagon tile unreachable), drinking from the brook beside it (thirst never above 50) while its hunger stood at 100, and died of `starvation` on day 282.
- **The game follows its rule.** The step-off is 03's rule as written: it looks at the neighbour, not beyond it. The spec does not say the miner should have got out, so the game is left as it is. The script built the trap, as a player who did not know the rule could; it is the same kind of fault as T-982's: a channel that parts a dwarf from the halls.

## Decisions made in the work

- **Script only (`cistern-well.ts`).** Before the cistern channels a tile, it forbids to traffic the tiles the channel would shut off (`channelPockets`): each walkable 8-neighbour whose walk, not through the tile, ends within `POCKET_LOOK` (200, *unmeasured*) tiles, with what it reaches. It does so once no dwarf stands in them (forbidden traffic keeps one already inside from walking out), and the channel waits till then. The miner then steps onto a neighbour that leads on, here the stair. When every walkable neighbour is in a pocket nothing is forbidden, since that would drop the miner into the channel. Every cistern channel goes through it (bank, shaft, breach, well column); only the breach on `p4-1` finds a pocket.
- **The rule is filed, not changed:** [T-1096-channel-step-off-into-nook](../../work/T-1096-channel-step-off-into-nook.md). A player can strand a miner the same way and nothing tells them which neighbour the miner will take.
- **No fun feature.** A miner marooned on a riverbank by its own channel, drinking from the brook as it starves, is a fault, as T-982 judged its cases.
- `sweep: batched` (script only).

## Measurements

Probes base (`t1089-base`, `ae2d4505`) against change (`t1089-shut-in`, the fix), `t982_need_probe.test.ts`, shift 0, window days 230 to 336:

| Seed, shift 0 | Base run | Change run | Living on day 336 | Need deaths in the run | Drink at its lowest |
|---|---|---|---|---|---|
| `three-years-p4-1` | 48598251485 | 48604231586 | 60 → 61 | 1 (#16777281 at (19, 40, 31), day 282) → 0 | 0 → 0 |
| `three-years-p2-3` | 48598434239 | 48604264531 | 75 → 75 | 0 → 0 | 306 → 306 |
| `three-years-p4-3` | 48598453010 | 48604290138 | 39 → 39 | 0 → 0 | 130 → 130 |

- On `p4-1` the change forbade (19, 40, 31) at t310200 and the breach was channelled at t310574 as before. #16777281 walked away and lived. The timeline otherwise ran on as the base's: the raid of day 331 killed 10 on both sides (11 deaths in the run against 12).
- The drink at 0 on `p4-1` is on both sides, on days 270 to 275 (the shortage that started the cistern), and nobody died of it.
- On `p2-3` and `p4-3` the change found no pocket: their DAY lines and deaths equal the base's to the tick.
- **Unit test** `test/unit/t1089-breach-pocket.test.ts` sets up `p4-1`'s works as they stand at the breach. Unguarded, the step-off is into the nook. With the pockets forbidden it is onto the stair, which stays joined to the wagon once the bank opens. It fails without `channelPockets`.
