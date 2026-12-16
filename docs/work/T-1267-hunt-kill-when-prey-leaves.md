# T-1267 — A hunt says "brought down" when the prey only fled off the map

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
