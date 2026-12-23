# T-1438 — System 19's line of fire costs 4x its 0.05 ms in a siege: every shooter's square of tiles traced again every 10 ticks

**Closed:** 2026-12-22, in t-perf-1222.

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** S · **Needs:** — · **Status:** open

## Why

System 19 (defense) has 0.05 ms. Without a fight it uses 0.005–0.01 ms. With hostile shooters on the map it is over (GitHub, run 51097649227):

| Fortress | 19 | x allocation |
|---|---|---|
| Year-6 siege save (56 gloam) | 0.21–0.22 | 4.3 |
| Three-year p2-3, year 3: worst four-week window | 0.10 | 2.1 |
| Three-year p4-1, year 3: worst four-week window | 0.04 | 0.9 |

The cost is T-1294's line of fire (2026-12-16). Every `FIRE_LINE_REFRESH_TICKS` (10) ticks, `fireLineTiles` (`src/systems/defense/fire-line.ts`) goes through every hostile shooter. For each one it reads every tile of a (2 × range + 1)² square, on one or two levels, and traces `lineOfSightRanged` to each walkable tile. In the siege save that is 0.23 of 19's 0.27 ms a tick locally (`lineOfSightRanged` 0.12, `blocksProjectile` 0.05). It comes to about 2.3 ms on the tick it runs, which also makes that tick spike. Shooters standing on the same tile, as a band at a door does, trace the same lines again. Shooters that have not moved since the last refresh are traced again too.

## What to do

1. Group the shooters by (tile, range, levels) and trace each group once, adding the group's size to the tiles' counts. The counts, and so `heavy`, stay the same.
2. Keep each group's traced tiles until it moves, or until a tile in its square changes (terrain, buildings, 14's revision). Refresh only the groups that changed.
3. Hash equality on the siege save over 600 ticks; the line of fire (`fireTiles`, `heavyTiles`) the same at every refresh.

## Evidence

- GitHub run 51097649227 (branch `t-perf-alloc-probe`, `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=fixtures,years`).
- Profile: `PROBE_CASE=profile PROBE_SAVE=siege` on the same branch (local).

## Spec

- `docs/02-systems/19-defense-and-traps.md` § Hearth alert retreat (the line of fire), `docs/01-architecture/performance-budget.md` (19's row: "Trap tiles indexed; check on entity step events, not per tick scans").

## Tests

- A unit test that ten shooters on one tile trace their square once, and that their tiles' counts are ten.

## Decision

Done in t-perf-1222 (2026-12-22); world hashes identical on six saves (see T-1434). Edit to t-siege-breach's 19 kept to `fire-line.ts`.

- Step 1: shooters are grouped by (tile, range) in the order first seen, each group is traced once, and its size is added to the tiles' counts. The counts, and so `heavy` (more than `RESCUE_MAX_SHOOTERS`), are the same. A unit test checks that ten archers on one tile trace as one.
- Not done: step 2 (traces kept across refreshes). It would need every terrain and building change near each group's square, and the siege's 19 is now 0.07–0.11 ms.

| GitHub, ms a tick (base → new) | 7763, run 51200907033 | 9V45, run 51196313269 |
|---|---|---|
| Siege | 0.216 → 0.108 | 0.142 → 0.071 |
