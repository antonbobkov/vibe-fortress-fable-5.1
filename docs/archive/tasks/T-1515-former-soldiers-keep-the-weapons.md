# T-1515 — A squad fights with wooden swords for five days while dwarves who left it carry the real ones

**Closed:** 2026-12-23, in 0938d57b1.

**Source:** measure run 51469695910, `three-years-p4-2` at shift 50 (`dwarf.frozen-2d (duty/On duty)` at tick 322800) · **Severity:** major (decide): six soldiers and the fortress's defence · **Size:** S · **Needs:** — · **Status:** done

## Why

The frozen-dwarf check named a soldier on duty, Ingrid Goldfoot, who had not moved for two days at thirst 91. The run had parts of the unquiet dead switched off (`DEAD_OFF`); nothing in the cause depends on them.

## Cause

Traced on GitHub (runs 51487479633 and 51491592498, the same seed-shift and switches). She is not stuck: she is in a fight that she cannot win, behind a door that the script keeps locked.

1. Day 266: an ambush of nine springs at the gate. The script stands the squad down, as the ambush outnumbers it (T-575). At t318300 one warrior is on his way down the gatehouse stair, so the script calls the squad back and orders it to kill him (T-596).
2. All six meet him at (33, 15, 27), one level over the stair's foot. The second line's doors lock behind them at t318529, when the alert's grace runs out, and do not open again.
3. **All six hold training swords.** In five days he takes 768 blows, every one for 0 damage. He strikes one of them at a time, and five are dead by t324395.
4. Her thirst passes the critical mark. T-1306 would open the line for her; T-1471 keeps it shut while a hostile stands on the stair within two levels of its foot, and he does. A locked door blocks everyone (10 § Eating and drinking), so she stays. Both rules are the script's, and each is right alone: the line held, and he never came into the halls.

**Why wooden swords.** The fortress had three iron short swords and two spears all that time, on five dwarves who are in no squad. They are the militia that the script's strong squad replaced on day 163. `SetSquadMembers` leaves a former member's weapon on it, a held weapon is not free stock (`realWeaponFree`), and no command takes it back: in a two-dwarf probe a sword stayed with the soldier who had been replaced for four days, and `ForbidItem` and `DumpItem` on it were accepted and moved nothing. So § Training's rule, that a soldier facing a hostile takes up a real weapon at once, found none. From day 175 to 266 the squad's weekly note reads `unarmed`, then `training_sword`.

So the lock and the post are the script's trade-off, not a fault to fix alone. The weapons are a gap in the game's rules: 16 § Equipment does not say what a dwarf who leaves a squad does with its kit. A player who replaces a militia meets the same thing.

## Recommendation (a change of a rule, so not built)

1. **Pick:** a dwarf who leaves a squad, and is in none, hands its weapon, shield and armour back to stock (dropped at the barracks, as replaced gear is). Tools (picks, axes) stay with a dwarf whose labor needs them. Cost: civilians who were soldiers are unarmed when cornered. The script stands soldiers down for an ambush by taking them out of the squad (T-575), so it would need another way to do that, or a grace of a day before the kit is dropped.
2. Smaller: `realWeaponFree` and the look it guards also count a real weapon held by a civilian in no squad, who hands it over. Only a soldier with a hostile in hand and a wooden weapon asks.
3. Script only: `keepStrongSquad` fills the squad first from those who hold a real sword, or orders iron short swords while the steel is not there. It hides the gap from the sweeps, so only with 1 or 2 refused.

Whichever is picked needs a paired sweep: it arms squads on every seed whose strong squad waits for steel.

Not recommended: opening the line with the warrior on the stair (T-1471: 48 dead), or leaving a fighting soldier out of the frozen check, which found this.

## Decision

2026-12-23, by the coordinating agent: build 1. As built (16 § Equipment):

- A dwarf taken out of its squad, replaced in it, or whose squad is disbanded puts the kit down on its own tile at once, and it is free stock: weapon, shield, armor, quiver, ammunition, vials and draughts. Those who join by the same command look for gear after it.
- In danger or in care (an alert that is not calm, a target, a flight or retreat, a patient) it keeps the kit and hands it in at the first dawn after. Put back in a squad before then, it keeps it. So the script's stand-down for an ambush works as before.
- One exception, not three: it keeps the tool in its hands, and a pick or an axe when it has mining or woodcutting enabled. Clothes are not kit.
- **No rule for a thing given by name:** nothing in the game gives a dwarf a thing by name today. The rule belongs with that feature if it is built.
- **Forbid and dump:** the Stocks panel marks a type and the map marks tiles, so no key acts on one held thing. The commands mark a held thing and the mark counts once it is put down; the spec now says so. Taking a marked thing from a civilian's hands is not built.
- A dwarf who left a squad in an older save owes nothing: put it in a squad and take it out again.

Tests: `test/unit/combat/t1515-kit-handed-in.test.ts`.

**The same cause elsewhere.** `three-years-p4-4` at shift 100 on `5da61c10c` (sweep 51459802055), replayed: the strong squad formed on day 170 with one short sword among six, while three of the militia it replaced carried two short swords and a spear to the end. It fell on days 184 to 186 by T-1514's way too: the gallery closed on day 180, its hatch was planned and never built, and the siege of 28 came over the wall by ladder and down the stair. The bars of iron are the script's choice (its iron goes to steel), so with three weapons handed in two of the six still have none.

## Sweep

Both fixes together (T-1514 and this), run 51495459721 on `0938d57b1`, paired with 51459802055 on `5da61c10c`, 80 seed-shifts. **Paired verdict: pass**; nothing at 1.5 noises. Deaths are means over the four shifts.

| | Deaths | Living at day 336 | Fallen |
|---|---|---|---|
| peril 0 | 0.25 → 0.25 | 493.75 → 493.75 | 0 → 0 |
| peril 2 | 31.5 → 37.5 (+6 ± 7.33) | 426.25 → 417.5 | 0 → 0 |
| peril 4 | 88.75 → 77.25 (-11.5 ± 12.57) | 282.5 → 279.25 | 1 → 0 |
| all | 120.5 → 115 (-5.5 ± 12.54) | 1202.5 → 1190.5 (-12 ± 35.6) | 1 → 0 |

Deaths by year, summed over the 80 (the seeds' death lists): 98, 163, 214 → 97, 139, 217. At peril 2 they are 43, 32, 44 → 42, 36, 65; at peril 4, 55, 131, 169 → 55, 103, 151.

The script now meets more ambushes at the gate (30 → 47 by its first answer), as it meets one no larger than its count of armed soldiers. Each costs what it did: 33 dead in 30, then 49 in 47. The rise at peril 2 is inside the noise and was not traced.
