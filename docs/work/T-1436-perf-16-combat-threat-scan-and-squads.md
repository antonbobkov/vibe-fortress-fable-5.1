# T-1436 — System 16 is 1.5x its 0.20 ms on the reference fortress, 2–3x in year 3's fights and 10x in a siege: the threat scan's radius query per hostile, and the squads' step

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** S · **Needs:** — · **Status:** open

## Why

System 16 (combat) has 0.20 ms. It is within it on the fixtures the timing suite gates: 0.09 ms on the played fortress (45 %) and 0.10–0.13 ms on the furniture fixture (50–65 %). It is over on every fortress with squads or a fight (GitHub, run 51097649227):

| Fortress | 16 | x allocation |
|---|---|---|
| Reference fortress (two squads of six) | 0.29–0.30 | 1.5 |
| Three-year p2-3, year 3: mean of the four-week windows (worst window) | 0.43 (0.58) | 2.1 (2.9) |
| Three-year p4-1, year 3 | 0.19 (0.23) | 0.9 (1.1) |
| Year-6 siege save (56 gloam) | 1.93–1.99 | 9.8 |

## Causes (CPU profiles, local)

- **`threatScan`, 1.65 of 16's 2.7 ms in the siege.** For every creature hostile to the fortress, every tick, it asks `spatial.inRadius(tile, THREAT_RADIUS, 'creature')` and filters the answer (`collect` 1.17 self). With 56 gloam on a few tiles that is 56 nearly identical queries a tick.
- **`stepSquads`, 0.98 in the siege and 0.27 on the reference fortress.** Each squad member's step reads `isCreatureHostile` per nearby creature (0.24), `inRadius` again, `fixedPost`, and `getBarracksForSquad` → 14's `zonesOfType` per squad per tick.
- **The `reequipAllSquads` handler, 0.18 in p2-3 at day 300** (`reequipSoldier` → `isAvailableItem`). It is counted as core by the timing suite (T-NEW `perf-core-is-mostly-event-handlers`).

## What to do

1. `threatScan`: group the hostiles by spatial chunk (or by tile) and ask `inRadius` once per group, or turn the scan round: for each fortress creature, the hostiles near it, from one pass over the spatial buckets. Use the `throttles` map the scan already has to skip hostiles whose state cannot have changed. Each choice must stay the same: the siege save's world hash over 600 ticks.
2. `stepSquads`: work out each squad's barracks and posts once per tick, or once per change to the squad or zone. Share the hostiles near a post between the members at that post.
3. Measure the reference fortress and the siege on GitHub.

## Evidence

- GitHub run 51097649227 (branch `t-perf-alloc-probe`, `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=fixtures,years`).
- Profiles: `PROBE_CASE=profile PROBE_SAVE=scripted|siege|<three-years-p2-3-day300 save>` on the same branch.

## Spec

- `docs/02-systems/16-combat.md` (§ Threat detection, § Squads), `docs/01-architecture/performance-budget.md` (16's row: "Only creatures with a target").

## Tests

- A unit test that `threatScan` with N hostiles on one tile makes one radius query.
- Hash equality on the siege save and the reference fortress.
