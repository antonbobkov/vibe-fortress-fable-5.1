# T-927 — The soil lining's walls are built of logs and burn when a blast lights them

**Closed:** 2026-12-10, in 51ca95ae.

**Source:** [T-904's work file](T-904-lining-broken-under-blast.md): T-893's tile watch (run 47572154803) and T-904's base probe (run 47957372916), six-year probe of `three-years-p4-1` at peril 4, breakers on · **Size:** S · **Needs:** — · **Status:** open

## Why

The three-year script places the soil lining's walls with any material (`materialChoice: 0`), and a wall is built of a block, a log, a bar or raw stone, so some of the lining's walls are logs. A blast lights every burnable tile in its shape and in the ring of 1 around it (03 § Blasting), and constructed wood burns anywhere (05). A Gloam powder charge at a gate door stands on the gate's level, and its ring reaches the lining a level down. On `three-years-p4-1`, at T-893's day-349 charge and again at T-904's base probe's day-323 charge, the lining's walls in that ring burnt down to floors of what lay under them. Those that were stone stood. Fire then spreads to the wooden walls beside them. Every burnt wall is a gap a sapper can dig through until the next calm lets the lining wall it again.

## What to do

- Have the script build the lining's walls of stone (raw stone or blocks; a material choice that refuses logs), as a player who knows that powder crews come would do. At least do this for the walls within reach of the gate's doors.
- Measure with the six-year probe `three-years-p4-1:4:1` (with `T893_WATCH` on the lining's walls at y −3), and with the batched sweep.

## Decisions

- The engine's `materialChoice` names one material, so the script chooses one per wall: the stone most found among the 40 raw stones nearest the wall's tile within a walker's reach (`liningStone`, `LINING_STONE_LOOK`, *unmeasured*), flux stones aside (the smelter wants them) and ores aside; with no stone in reach, any material as before, since a wall of logs beats a gap. It applies to every wall of the lining and of the farm's underside, not only those near the gate's doors. No rule of the game changes (no `PlaceBuilding` choice of "any stone"), so this is a script-only change.
