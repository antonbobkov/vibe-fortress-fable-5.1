# T-1267 — A hunt says "brought down" when the prey only fled off the map

**Closed:** 2026-12-16, in 7e1206e14.

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

At Boarkeep (a frozen tundra hall, Year 1), the log said:

- "Brida Brightmark has brought down an elk." (Autumn 24)
- "Ingolf Darkbrow has brought down an elk." (Autumn 24)
- "Brida Brightmark has brought down a mammoth." (Winter 8), next to "Brida Brightmark carries no ammunition for the hunt."

The hall was short of food all winter, so I looked for the meat. There was none. No raw meat, hide, tusk or fat appeared at any point. On Winter 13 the map held one corpse (a gloam raider's) and two skeletons (the drowned Thane's and a gloam archer's). No elk or mammoth remains were anywhere. A butcher's shop was built on Winter 12, and Jobs showed no butcher job (`reports/audits/2026-12-16-playtest-18/stocks-no-meat.webp`: food is all plants).

The likely cause is in `src/systems/jobs/steps.ts`, `stepHunt`. Case 1 treats any quarry that is no longer alive (`!entities.alive(targetId)`) as killed. It emits `HuntKill` ("has brought down …") and grants hunting XP. But a wild animal that is hurt or frightened flees, and one near an edge goes to `leave` and is despawned with `AnimalLeft` (`src/systems/animals/brain.ts`, `startFlee` and `case 'flee'`). That also makes `alive` false. The elk had "lost a limb" four times, so they ran. The hunter then waits `CORPSE_WAIT_TICKS` for a corpse that never comes and ends the job.

`09` § Hunting says "On kill: …". Nothing there covers quarry that leaves the map.

Also seen: `FIELD_BUTCHER_PERCENT` (`src/systems/foraging/constants.ts`) is not read anywhere. `09` says corpses bigger than `CARRY_MAX_SIZE` are butchered in place at that yield, but `stepHunt` picks up any corpse. Check this while in there; a mammoth is the case.

## What to do

- Emit `HuntKill` only when the quarry died. `CreatureDied` names it; `AnimalLeft` does not. A quarry that left the map ends the hunt with `HuntAbandoned` (reason: escaped) and a note: "The elk got away from Brida Brightmark."
- Check that field butchering of large corpses (`CARRY_MAX_SIZE`, `FIELD_BUTCHER_PERCENT`) is implemented as `09` says, or make the spec say what is done.

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` § Hunting: a quarry that leaves the map is not a kill; name the line.

## Tests

- A unit test: a hunt whose quarry is removed by `AnimalLeft` emits no `HuntKill` and grants no XP.
- A unit test: a mammoth killed by a hunter leaves meat at `FIELD_BUTCHER_PERCENT`, or whatever the spec settles on.

## Decision

- **A kill is a death.** 11 marks a claimed hunt whose quarry gets `CreatureDied` (it sets the job's `diedTick` at the death, which the corpse wait already counted from); a quarry gone without that mark left the map. The hunt is cancelled (`target_gone`) with `HuntAbandoned { escaped, species }`, a note: "The elk got away from Brida Brightmark." No `HuntKill`, no kill XP. 09 also drops its hunter assignment on `AnimalLeft` (the hunt's `JobCancelled` names the tile, not the animal, by then).
- **Field butchering is wired, as 09 said.** A corpse of size > `CARRY_MAX_SIZE` (elk 110, yak 120, mammoth 220) is not carried: the hunter works `BUTCHER_TICKS` at the corpse, no workshop needed, and 09's `onComplete` of the hunt leaves the products on the corpse's tile at `FIELD_BUTCHER_PERCENT`, each count rounded half up (mammoth: 11 meat, 1 hide, 5 bone, 4 fat, skull and two tusks whole). The products are left for the haulers rather than carried one by one by the hunter ("hauls the products" in 09 now says so). A big corpse of a species without `butcherable` is left where it lies.
- Trade-off kept: an elk now gives 5 meat in the field where a workshop gave 9 (the rule as specified; logged nowhere else, the spec's *unmeasured* marks stay).

## Progress

Done on branch `t-pt18-hunt`: code, spec (09 § Hunting, § Butchery, § Registrations; 11 events; event catalog), test `test/unit/foraging/t1267-hunt-kill-or-escape.test.ts`.

Gates: CI 49900901346 green (unit 7218, e2e 64). Paired sweep 49897490763 against master base 49894442562 (default shifts, no env): pass (deaths +6.25, +1.35 noises; living -6, -1.37 noises; 7 of 80 timelines moved). Golden world hashes and render goldens unchanged.
