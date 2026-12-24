# T-1509 — The mist and mere lines jump to the water's level, one below the shore they speak of

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 7) · **Severity:** minor — the click shows cut rock around the water and none of the shore · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Thunderrest, Spring 21: "Mist gathers on the black mere. Tomorrow night the drowned walk: 1 of them, from the shore around (61,27,z26)." goes to z26, the level of the water, and so does the line that first tells of the mere. The shore, where the drowned come out and where a player would post guards, is z27; at z26 the land around is cut rock. `MistGathering` carries the mere's centre (`src/systems/threats/mist.ts`, line 160), a water tile.

## What to do

Name and focus the shore: a tile of `terrain.mereShore()`, best the one nearest the fortress, or the centre's column at the shore's level.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § Mist nights ("the count comes out on the mere's shore").

## Tests

- The tile of `MistGathering` is one a walker can stand on, beside the mere.
