# T-1437 — System 18 is at its 0.20 ms on the furniture fixture and 12x it in a siege: the loot search per member and the fortress snapshot

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-417 (2026-10-22) set system 18 (threats) to 0.20 ms when it measured 0.14–0.17 ms on the furniture fixture. Today (GitHub, ms a tick):

| Fortress | 18 | x allocation | Run |
|---|---|---|---|
| Furniture fixture (15 cavern monsters, 3 hillfolk) | 0.20–0.23 | 1.0–1.1 | 51096128346, 51097649227 |
| Reference fortress | 0.20–0.21 | 1.0 | 51097649227 |
| Three-year seeds, year 3: mean of the four-week windows (worst window) | 0.13 (0.15) p0-1, 0.18 (0.22) p2-3, 0.17 (0.20) p4-1 | 0.6–1.1 | 51097649227 |
| Year-6 siege save (56 gloam loitering) | 2.53–2.56 | 12.7 | 51097649227 |

Same machine, interleaved (local i5-9400F): furniture 0.20 ms at 2026-10-22's master, 0.28 ms now (1.4x); reference fortress 0.19 → 0.28 ms (1.5x). A local A/B of T-1259's merge (9c68add5e, "cavern monsters wander their pocket again") on the furniture fixture: 0.27 and 0.31 ms before it, 0.36 and 0.33 ms after it (+15 %).

## Causes (CPU profiles, local)

- **Siege: `memberThink` → `findUnattendedItemWithinRadius`, 2.3 of 18's 3.6 ms.** Every loitering party member that can loot searches the items within `LOOT_RADIUS` (6) on each think. `bestUnattendedItems` hands back the candidates ranked by value band. The loop still visits every candidate, and for each it asks `value()` (0.55), `zoneAt` and `zone()` (0.23) and `reachable` (0.2). It does not stop at the first reachable winner of the top band, which is what the band index was built for (`performance-budget.md` § Measurement). 56 gloam on the same few stockpiles repeat nearly the same search.
- **All fortresses: `fortressTargets`, 0.09–0.11 locally on the furniture fixture.** The one shared snapshot per threat step walks every creature with `C.Creature` (traders and animals too), and for each fortress creature works out `spotRadius` with `wornSpotRadius` (its worn enchantments) and `effectValue`.
- **Cavern monsters: `stepCavernMonsters`, 0.10–0.13 locally**, with `pickRandomCavernTileInBand` reading a 21×21 window (and a label per tile) for each pick (0.04 self). T-1259 added the pocket test.

## What to do

1. Loot: walk the ranked candidates band by band and stop at the first reachable one in the best band, as the index allows. Share one search per party per tile per tick (members on the same tile get the same answer), or remember the answer for the member until the items or the party's loot list change. Each choice must stay the same: the siege save's world hash at every 100 ticks over 600.
2. `fortressTargets`: keep each fortress creature's `spotRadius` until its equipment or effects change. Read fortress creatures from a list of the fortress's (10's `list()` plus tame animals), not from every creature.
3. `pickRandomCavernTileInBand`: keep each pocket's floor tiles per (label, z band), rebuilt when the labels change, and pick from that list.
4. Measure on GitHub: the furniture fixture under 0.17 ms on a typical runner, and the siege save.

## Evidence

- GitHub run 51097649227 (branch `t-perf-alloc-probe`, `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=fixtures,years`); timing run 51096128346.
- Profiles: `PROBE_CASE=profile PROBE_SAVE=furniture|siege` on the same branch.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` (loot, cavern monsters), `docs/01-architecture/performance-budget.md` (18's row: "loot search bounds bestUnattendedItems to same-z Chebyshev square"; § Measurement).

## Tests

- A unit test: a party of N looters on one stockpile makes one item search a tick, not N.
- Hash equality on the siege save and the furniture fixture.
