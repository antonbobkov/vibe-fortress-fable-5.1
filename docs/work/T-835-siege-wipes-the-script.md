# T-835 — The three-year script's fortress is wiped by its first peril-3 siege

**Source:** T-802 ([report](../../reports/audits/2026-11-28-peril-grows-with-renown.md), § Six years) · **Size:** L (a trace, then the script grows its army with wealth, then the reference moves) · **Needs:** T-842 · **Status:** open

## Why

On `playtest-1126-p2` the three-year script's fortress does not survive a peril-3 siege:

- at peril 2 with T-802's rule, renown reaches 60 in Year 5, and the first siege (32 strong, with 6 trollkin and 2 hexers) comes in Year 6. The fortress goes from 80 to 0 living, with 80 dwarf deaths;
- at peril 3 on master (`f1c62fc4`), a siege of 24 and the raids around it wipe it out in Year 5, with 43 deaths, from 43 living.

On `three-years-p2-3` the same sieges cost 1 to 10 dwarves a year. The sweep plays three years and never meets these sieges at peril 2, so it does not see this.

## Owner's decision (2026-11-29)

"The scripted player should grow army with wealth (and benchmark targets should reflect that)." The owner expects raids to grow with wealth, and a fortress that invests in its army to repel them. So the answer here is not only a siege answer: the three-year script grows its military as the fortress grows, as a sensible player would (more squads, steel when it has it, training, archers on the gate's fortifications), scaled to its wealth or renown. Then the sweep's reference is set again from the new script's figures, by decision, so the benchmark measures a fortress that arms itself (balance.md § Three-year sweep; `SWEEP_REFERENCE`, the drift reference). Coordinate with T-842 (the army against the raid it draws), whose arena tells what army is enough.

**From T-823 (the picklock, adopted 2026-11-29 at a cost of −42.75 living, 2.02 noises, all at peril 4):** after a siege breaks the gate, the next raid's picklock opens the unguarded second line (`p4-4` shift 0: 32 dead on day 203). The script's answer belongs here: post a war dog (from spare dogs) behind the second line, which on one probe turned that 32-death siege into 5; a soldier or a candle at the second line also scares a picklock off (18 § Siege breakers). See [T-823](../archive/tasks/T-823-siege-breakers-picklock.md) and [T-844](T-844-stalled-gate-swap.md).

**From T-824 (the sapper, a cost of +22.25 deaths, 2.68 noises, and −28 living, 2.93 noises, all at peril 4):** every sweep tunnel is one tile of soil from the open ground beside the gate into the cave farm one level down (the farm is sited where the soil is), dug on the raid's first day, so the iron gate no longer holds a raid in year 3. The deaths come on the breakthrough day: dwarves still outdoors when the raid comes in, and where the squad falls, the halls (`p4-1` shift 0, 26 dead on days 278 to 280). The script's fuller answers belong here: line the soil at the gate's foot (the cave farm and the stair shaft's soil levels) with built walls, or site the cave farm in rock, once raids are named "with sappers" (18 § Siege breakers, diggers; 19 § Against a sapper); and an army grown with wealth to meet the raid at the second line. See [T-824](../archive/tasks/T-824-siege-breakers-sapper.md).

## What to do

1. Trace the Year-6 siege on `playtest-1126-p2` at peril 2 (the T-802 probe: `test/scenarios/t802-probe.test.ts` on the branch `t802-tmp-probe-rule`, `-f suite=scenario -f scenario=t802a`, with `T802_TRACE=1` for the step and siege lines). Find how the siege gets in: trollkin breaking the gate (14 § Doors, `DOOR_BREAK_TICKS`), hexers, a door left open, or the alert. Find what the script does in answer (16 § Alerts, the squad).
2. If the script lacks an answer a player would give (a second gate, a squad at the breach, traps on the approach), teach it one, as T-816 does for whims. If no reasonable answer exists, it is a balance finding for the owner: the trollkin formula, the siege row of peril 3, or T-802's step.
3. Re-measure the six-year probe at peril 2 and peril 3.

## Trace (2026-11-29)

The six-year probe is T-802's with a trace (`test/scenarios/t835-probe.test.ts` on the branches `t835-tmp-probe-base` and `t835-tmp-probe-rule`, not merged; `-f suite=scenario -f scenario=t835a` for peril 2, `t835c` for peril 3). Every 300 ticks while a raid or a siege is on the map it logs the party, the gate's and the second line's doors with their lock state, the squads and the marksdwarves' places, and every death with its tile and killer. Base: this branch's start, `2b1dff53` (T-842 on master with T-823, the picklock), runs 46345534294, 46345537723, 46350042540 and 46350152838.

| `playtest-1126-p2` | Year 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Peril 2: deaths | 0 | 0 | 4 | 22 | 59 | 0 |
| Peril 2: living at the year's end | 14 | 37 | 63 | 59 | **0** | 0 |
| Peril 3: deaths | 0 | 2 | 5 | 1 | 81 | 0 |
| Peril 3: living | 13 | 35 | 60 | 80 | **0** | 0 |

The gate sits on a ridge four tiles wide, with lower ground on both sides. How the fortress fell:

- **Peril 2, Year 4 (day 380): a raid's ram.** A raid of 15 brought the ram (peril 2 has no siege, so a raid brings the pair) and broke the north gate door, of slate, in a day. 16 died, at the gate and in the shaft.
- **Peril 2, Year 5 (day 469): the picklock, a slate door, a shut-out third of the fortress, and a corner.**
  - The renown step came on day 448 (`PerilRose`), and with it sieges on the schedule. The metal gate was ordered that day; one door was swapped to iron on day 450, and the north door still stood of slate when the siege of 32 came on day 469. Its picklock picked the slate door in about 1,400 ticks, and a trollkin broke it 74 ticks later.
  - The second line was locked, but 26 dwarves were outside it: the line locks on its grace (19 § Hearth alert retreat), and the dwarves at work in the cave farm, the shaft and its coal drifts were shut between the gate and the line. The siege killed 24 of them in the shaft and the cave farm and 2 at the stair's foot.
  - The siege then walked into the halls past four locked doors: the stair's foot's north-east corner was dug, and a walker steps diagonally between two doors (22 § Movement: only a wall, tree, boulder or fortification beside a diagonal stops it). 12 died inside, and 17 at the gatehouse and outside. 59 dead, none left.
- **Peril 3, Year 5 (day 498): the warning lost, the gate open, the same kind of corner.**
  - A raid of 20 came on day 495. The siege's warning came while that raid was on the map, and the script cleared every warning while a raid was there (`if (raid) state.warnedUntil = -1`). The raid left on day 497, the watch looked (T-653), the alert came down, and the siege of 32 arrived 180 ticks later on a gate whose doors had just unlocked. The alert went up again 20 ticks after it.
  - Members of the siege walked through the south door before it locked, down the shaft to the stair's foot. Then a breaker broke the south door, of iron, 1,070 ticks after the siege came.
  - Behind four locked doors of the second line the siege killed 64 dwarves in the halls within two days, and 15 more at the gate and in the shaft: the foot's south-east corner was floor. 81 dead, none left.
- **The squad** took no part: its six soldiers stood behind the second line as the script waits for a siege, and were killed there with the civilians. The two marksdwarves had no slit to stand at.
- **The answer is the script's, not the balance's.** Each way in is one a player closes: a metal gate before the raids that bring a picklock, a warning kept, a second line that lets its own people in and has no open corner, and marksdwarves at a gallery for the siege (T-842). The follow-up for the corner, which a player who does not see it cannot know of, is [T-NEW-diagonal-past-locked-doors](T-NEW-diagonal-past-locked-doors.md).

### The six years after (the script at `4d56c729`, runs 46356530826 and 46356533665)

| `playtest-1126-p2` | Year 1 | 2 | 3 | 4 | 5 | 6 | Deaths in six years | Living at the end |
|---|---|---|---|---|---|---|---|---|
| Peril 2, base: deaths | 0 | 0 | 4 | 22 | 59 | 0 | 85 | 0 |
| Peril 2, T-835 | 2 | 3 | 4 | 12 | 6 | 6 | **33** | **78** |
| Peril 3, base | 0 | 2 | 5 | 1 | 81 | 0 | 89 | 0 |
| Peril 3, T-835 | 1 | 2 | 7 | 4 | 6 | 5 | **25** | **76** |

- At peril 2 the iron gate was ordered on day 170, when the army formed, and both doors were iron by day 178. Three raids' rams (days 382, 474 and 582) each broke an iron door, for 5, 5 and 4 dead where the slate door of the base's Year 4 cost 16, and the sieges came only in Year 6 (the renown step on day 610). The siege of 32 broke both iron doors in a day; its picklock reached the second line and the war dog behind it barked it away (`LockPickHeard` by the dog). Nobody died in that siege.
- At peril 3 the siege of 25 in Year 3 and of 32 in Year 6 each broke the gate and put a picklock at the second line, which the dog drove off both times. Two corners of the stair's foot were dug on day 282 and two more on day 316, by the fortress's own digging, and were walled at once.
- The gate on this seed stands on a ridge, so it has no gallery (`three_years_gallery`: open ground both sides); the marksdwarves waited below. The fortress survives the sieges by the second line alone, now that the line holds and takes its own people in.

## Decisions made in the work

- **The army scales with adults, not renown.** Renown is wealth and population together (18 § Renown), and the dwarves are what an army is drawn from, so `armyPlan(adults)` reads the adults: soldiers 15% of them in pairs (each with a sparring partner), from the first squad's six to twelve in a second squad of six (`Shields`); a marksdwarf for each twenty adults, from two to four. These are T-842's "enough" (twelve and four at 80). The first squad keeps T-603's roster rules; the second is picked the same way from the adults no role holds, trains in the same barracks (16 § Training: a squad with no barracks of its own trains at the first), and takes the first squad's orders, stations and stand-downs.
- **The marksdwarves come earlier where sieges come.** Their squad formed at 30 adults (T-603). Now it also forms 56 days before the first siege the schedule preview shows, so a peril-4 fortress has them when its Year-2 siege comes; they are what breaks a siege (T-842).
- **Steel, then iron.** The five soldiers of the ambush bar still get their steel first, and while it is owed the forge keeps the iron for the steel (T-616). The rest of the army, and the marksdwarves' helm, mail shirt and greaves, are forged of iron, from iron to spare (twenty bars) while the five's steel is owed and freely once it is not; then the rest are put in steel as it comes. T-842: iron marksdwarves at the gallery break 21 of 24 peril-2 sieges against steel's 23. A batch of iron bolts (25) is forged for each marksdwarf.
- **The gallery's ditch is a row of candle stands.** T-842's arena used a dug ditch. A channel over the cave farm, which lies under the east side of the gate on most maps, would open the farm to the sky, and over lower ground a channel makes a ramp a raider climbs. A candle stand is impassable and stops no missile (14, 22 `blocksSightAt`), costs a stone block, and lights the gate against a picklock when a candle is to hand. Logged in fun-features as "A moat of candles".
- **The gallery's site.** Beside the gate, east, then west; then rows along, a column or two out, or north or south of the gate aside from its column; it must see the tile outside a gate door within a crossbow's range (12), its ground must be open floor, a shrub, a tree or a boulder (felled or dug first) or the hill's own rock, with no building and no zone but the general stockpile, a meeting area or the gatherers' zone, whose tiles it takes. Where the gate lies in a cut, the gallery is dug into the hillside and the rock is its walls. The stair to the halls must pass natural rock only, every tile around it rock, and open on the hearth hall or the dining hall, so the gallery adds no way into any other level. The two sites beside the gate are kept from workshops from the first day where raids come. Where none fits, the script looks again each week. 9 of the 13 peril-2 and peril-4 sweep maps have a site at the opening; a gate on a ridge (`playtest-1126-p2`, `three-years-p2-4`) has none, and there the marksdwarves wait below as before. A floor built out over the lower ground was considered and left: its stair would open on the lower ground.
- **The stair is dug while the room has a way in, and the way in closed after.** A stair's worker stands on it or above it (03), so the column is dug top down from the room. The room's last wall (in a hillside, a slit and the stand before it) goes up once the stair is dug; for those hours the gallery is a second way into the halls, so the stair is asked for only while the alert is Calm and no threat is on the map.
- **The marksdwarves stand at the gallery under a raid's, a siege's, a warning's or an ambush's alert**, once the gallery is joined to the halls, by a station order at the room's middle tile. They shoot breakers first (T-839). With an ambush the squad fights, they go out with it as before.
- **A war dog behind the second line, from spare dogs.** Once each watch post has its war dog, the next goes to a squad of its own (`Line Dog`), stationed in the south corridor two tiles from the stair's foot, within a picklock's hearing of all four inner doors. The squad counts are then six, the most there are (Gate Guard, Bolts, Shields, the two watches and the dog). In the six-year runs the dog drove the picklock off the second line in each of three sieges.
- **A sally only where the army is clearly stronger.** A raid at the gate is met in the field when the soldiers in steel at Proficient are six or more and at least half the raid's members alive and to come (T-842: 12 to 22 broke every raid for 0.7 dead, 12 to 26 for 4). The squads stand outside the north door and are sent after the raiders outdoors, nearest first, and stay out for that alert, as the gate locks behind them. Sieges are never sallied against.
- **The metal gate once the army forms.** Every raid brings a picklock (T-823), and a metal lock is barred; a sensible player forges the gate's doors of iron once the forge and the army stand, not a season before the first siege. On the trace's seed the swap began with the renown step and the north door was still slate when the siege came.
- **A gate door a breaker has worked at is put up again** while Calm with no threat on the map (14 keeps the work by door). Its own door comes back to put up again.
- **A siege's warning is kept through a raid's alert.** The script cleared every warning while a raid was on the map; at peril 3 that let the alert come down 180 ticks before the siege arrived.
- **The second line's corners are walled**, and **the second line lets its own people in.** Both are what the trace found (§ Trace). Letting in: under the alert, while both gate doors stand and no hostile is below the surface but deeper than the halls, a dwarf in the shaft, the cave farm, the coal drifts off it or at the stair's foot opens the line's doors; they lock on the alert again once nobody is there, at once, the grace being past.
- **The second line lets its people in only under a warning.** The first version opened it whenever a dwarf was between it and the gate under any alert and no hostile was below the surface. The first paired sweep (runs 46381630487 and 46381675558, against master `d4dfe6ac`) traced its worst movers to it: on `three-years-p4-4` at shift 100 the siege of day 184 broke the iron gate while the line stood open for a straggler and killed 23, where the base, its line locked, lost 1. Now it opens only while no party but a caravan is on the map.
- **The sapper (T-824, merged 3417fc30, the orchestrator's note): line the soil at the gate's foot.** Every T-824 sweep tunnel was one stair from the open ground beside the gate and one tile of soil into the cave farm. From 28 days before sappers can come (the schedule peril's `siegeBreakers` row, with its renown) or once a tunnel has been dug, the script digs and walls every natural soil wall orthogonally beside the cave farm or the stair shaft on the two levels below the surface, and paves the open ground over the farm (not the gallery's site, and no zone's tile), at the kit's priority, once a day while Calm. Soil under the farm is left: a tunnel that comes up into the farm from two levels down takes three stairs and more soil, heard long before it is through. Moving the farm into rock was not taken: a farm plot needs soil, mud or cave loam (07 § Farm plots).
- **A fortification waits for a creature on its tile, as a wall does (a game rule, 14 § Placement).** The first paired sweep failed eight seed-shifts on T-176's invariant `creature.on-impassable`: a gallery slit finished under a hauler left it standing in the fortification. 14 already made a wall's build wait for creatures on its tile; a fortification, which no walker can stand on either, now waits too (`canComplete` in `buildings/build.ts`, with a test beside T-216's). A candle stand finished under a dwarf moves it to a free tile beside it, but beside the gate's walls the middle stands had none, so the script puts the stands up from the middle outward.
- **T-844 folded in only in part.** The metal gate's timing (above) is what the trace needed. Its stalled deconstruct job and its cancelled second door were not seen in these runs and are left to T-844.
- **T-841 left alone.** The gates in the six-year runs broke to several trollkin, not to a dropped ram.
- **The six-year probe stays off master** (`t835-tmp-probe-*` branches), as T-802's did: an `(M probe)` scenario runs hours and would join the scenario suite.
- **The six-year figures are of the script before master's T-836** (renown from portable wealth), base and change on the same master; the sweep and the reference are of the script on T-836, as the coordinator asked.

## Done

- [x] The trace and its finding recorded here (§ Trace).
- [x] The change, with the six-year figures before and after (§ The six years after).
