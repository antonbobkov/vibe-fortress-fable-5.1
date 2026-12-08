# T-922 — A dwarf starves shut in a sealed tunnel's stair

**Source:** [T-908's work file](../archive/tasks/T-908-sapper-up-into-cave-farm.md), its six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47752960508, branch `t908-cave-farm` at `1a81039e`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On that probe day 231's sapper cut a stair down from the gate's ground at (3, −4, 0) and dug one tile into the lining's tile (3, −3, −1) beside the cave farm, whose wall was planned and not yet built. `keepTunnelsWalled` walled the tunnel on day 234 at (3, −2, −1), and `keepShaftsFilled` channelled the stair's top on day 234 and laid a floor over it on day 237. A dwarf died of starvation on day 254 at the stair's foot, (3, −4, −1), under a Hearth alert (the ambush trace marks it a soldier): shut in between the floored top and the walls, as far as the trace shows. The base (run 47752934643) had no such death; its tunnels went elsewhere. On the next commit (`e18a9472`, run 47816973907), whose underside waits for the lining's walls, day 231's tunnel went elsewhere too and nobody starved, so this was not seen again, but nothing in the sealing rules prevents it. Master `15636ac4`'s own probe (run 47852971325) starved two dwarves in tunnels' stairs a level under the gate's ground, at (2, −4, −2) on day 298 and (1, −5, −2) on day 341, both under a calm alert, after the tunnels of days 231 and 277 were walled.

## What to do

- Trace the dwarf: when it went into the stair, what it was doing (a builder or miner on the sealing jobs, a hauler, a sheltering civilian), and which wall or floor closed it in.
- Have the script answer as a player would: seal a tunnel only with no fortress creature inside the part being shut off, or leave a way out until the last tile is placed.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.

## What the trace found

The trace probe on master `15636ac4` (run 47958066911, `T873_ALL` snapshots every 200 ticks around the deaths) shows both dwarves were builders of the walls the script put in front of a tunnel's wall (T-907). Each stood on the far side of the wall it built:

- **Day 298, at (2, −4, −2).** Day 277's leftover walls at (3, −4, −2) and (3, −3, −2) were placed on day 280, together with the channel of the tunnel's top. Their builders came in by the top, still a stair, and one stood at (2, −4, −2), the foot of day 231's stairs, whose top had been floored since day 235. The wall at (3, −4, −2) was built at tick 336300 and shut him in; he stood there `idle` until he starved.
- **Day 341, at (1, −5, −2).** Day 322's leftover walls were placed on day 323. Their builder came in from the hollow by day 277's stair beside it (T-913) and stood at (1, −5, −2). The wall at (2, −5, −2) was built at tick 388200 and shut him in.
- **Why there.** A builder stands on the walkable tile beside the wall nearest it as the crow flies (`chooseStand`, 11 § Job steps), and the fortress lay beyond the dead end. No rule did other than it says; the gap is the script's.
- **The same fault in T-915's probe** (`defence-year-6` at cadence 30, run 47956896933, its `T-NEW-shaft-floor-seals-dwarf.md`). A floor went over a channelled top with a dwarf on the stair a level under it, and he died of thirst on day 77 with 55 drinks in stock.

## Decisions made in the work

- **Forbid the inside first, with nobody in it.** This is what a player does: look, forbid the tunnel (03 § Restricted traffic), then seal it. A tunnel's inside is its dug tiles past its start and before its wall, with its mouth too when it is walled beside it. It leaves out the tops a miner stands on to channel, floors open to the sky, and the gate's stair (`insideOf`, `tunnelInside`). The inside is forbidden to the fortress before the wall is placed, and before any top, leftover floor or hollow ground is filled, and only while none of the fortress's creatures that could still walk out stands on it (`forbidInside`). Otherwise the sealing waits for the next look. A forbidden tile is no stand tile and no dwarf's path (22 § Passability; 11 `standTiles`), so no builder stands inside and nobody walks in after.
- **No top is filled over a creature.** No top is channelled, floored or walled while a fortress creature stands on the stairs under it, whatever its walker region; the next look tries again. This is the T-915 shape.
- **Wall a leftover floor only from outside the inside.** A floor in front of the wall gets its wall only when a tile beside it that a dwarf may stand on lies outside the inside: the hollow, the fortress's drift. A floor deep in a tunnel is left. It is shut off with the inside once the tops and the hollow's ground (T-913) are filled, so no sapper can stand on it. This narrows T-907, which walled them all.
- **Nothing past a through tunnel's wall is inside.** A tunnel that breaks through was heard too (its `TunnelClose`), and its heard route runs on to the fortress's tile. In the first change probe on `15636ac4` (run 47981534280), that route forbade the stair beyond day 231's wall, the wall's only stand tile. The wall was never built, the tunnel stayed joined to the cave farm, the later tunnels broke into its stairs, and 54 died in Year 4. Now a through tunnel's tiles from its wall on are never inside.
- **Cost.** Forbidden tiles stay forbidden: the fortress no longer walks its old tunnels, and the items in them are not fetched. The interior floors of a tunnel are no longer walled (T-907 walled 4 more on p4-1's day 323).
- **Open.** Whether 14 should refuse, as a rule, a construction that would leave a creature with no way out is a spec question that T-915's follow-up raised. It is not done here.

## Measurements

Owner's process of 2026-12-08: a script fix is gated on CI, the probe of its seed (base vs change), a unit test that fails without it, typecheck and lint; the paired sweep, defence and instrument are batched on master. The sweep, defence and instrument runs queued for this task were cancelled unrun.

Six-year probe `three-years-p4-1:4:1` (breakers on, `T890_ECHO`, `T890_BREAKDUMP`, `T827_TRACE`), deaths / living at each year's end:

| Run | Code | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Deaths |
|---|---|---|---|---|---|---|---|---|
| 47957261359 | base `t913-base`, master `7a73cac9` | 1 / 13 | 5 / 30 | 7 / 61 | 10 / 69 | 8 / 75 | 5 / 77 | 36 |
| 47986820530 | change `f07e5ea7` | 1 / 13 | 5 / 30 | 7 / 61 | 10 / 69 | 8 / 75 | 5 / 77 | 36 |
| 47852971325 | master `15636ac4` (T-908's base) | 1 / 13 | 5 / 30 | 7 / 58 | 18 / 58 | 6 / 77 | 7 / 76 | 44 |
| 47986816982 | the change on `15636ac4` (`1321497d`) | 1 / 13 | 5 / 30 | 5 / 52 | 12 / 70 | 4 / 78 | 3 / 79 | 30 |
| 47996494100 | the final change on `15636ac4` (`326f3451`) | 1 / 13 | 5 / 30 | 5 / 52 | 27 / 53 | 9 / 56 | 8 / 60 | 55 |

- **On master's timeline no tunnel is dug.** Since T-908 lined the soil under the cave farm, nine sappers come and none breaks in, so none of this code runs. Base and change are equal year by year, with one dwarf starved outdoors on day 448. The final commit only adds a step taken while filling a hollow's ramp, so it plays the same.
- **The faults are on `15636ac4`'s timeline**, the probe T-922 was filed from. Branch `t913-on-15636ac4` carries this task's commits on that master.
  - Base: 5 tunnels broke in. The sappers of days 322, 382 and 456 started at the foot of day 277's stair beside the hollow (T-913). Two builders starved, shut in on days 280 and 323 (T-922, traced above).
  - Change: on day 280 the script channelled the two ramps beside day 277's stair and walled the floor and the ramps' holes; the hollow kept its other ways up. Of the 9 tunnels that broke in over six years, every one started on the open ground and none at a tunnel's foot. Nobody was shut in.
  - The only starvation left is the base's own outdoor one (day 448 here, 463 and 488 on the change).
- **The change's two runs part after day 280.** The final commit forbids the soil a channelled hollow ramp turns into a ramp beside the stair's foot. That one tile leaves the floor (3, −4, −2) unwalled, and the timelines part. Year 4 then holds 12 deaths in one run and 27 in the other. The 27 are outdoor deaths in the raids of days 370–371 and 438–439, which the script answered by standing down, plus 3 to a tunnel from the open ground on day 382; none comes through a sealed tunnel or a tunnel's foot. One six-year timeline per side cannot price this, and the batched sweep on master will. On master's own timeline the change plays equal (above).
- **CI** 47996497516 at `276159ab`: pass (also 47977928985 and 47986823912 on the earlier commits).
- **Unit tests** `test/unit/t913-old-stair-beside-hollow.test.ts` and `test/unit/t922-shut-in-tunnel.test.ts`. T-913's first test and T-922's first three fail on master's script (checked); T-913's second, the hollow's only way out, guards the fill. T-922's fourth, the heard route past the wall, fails on the change's `687e301b` before the fix it guards. Typecheck and lint are clean; the T-893, T-903, T-907 and T-908 unit tests still pass.
