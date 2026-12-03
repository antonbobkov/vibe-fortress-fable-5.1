# T-875 — The script's cave farm strip is rejected as `bad_zone_tiles` on three-years-p4-5 (master)

**Closed:** 2026-12-03, in dd1c4e55, 63d942a4.

**Source:** T-868's base sweep on master `2aa750de`, run 46981843841, job `sweep (p4-5, 150)` · **Size:** S · **Needs:** — · **Status:** open

## Why

On master `2aa750de`, `three-years-p4-5` at shift 150 fails in the script, not in the game:

`tick 392400: CreateZone rejected (bad_zone_tiles): {"type":"CreateZone","zoneType":"farm_plot","tiles":[71551, … 71701]}` (30 tiles), from `checkCaveStrips` (test/scenarios/three_years_economy.ts, about line 2081), called from the fortress script's work orders.

`checkCaveStrips` filters each tile by `buildings.zoneTileQualifies('farm_plot', t)`, a floor and no zone, yet 14 rejects the whole set. So 14's `CreateZone` checks something per set or per tile that the filter does not (connectivity of the tiles, a building or an item on one, a tile's soil or light), or the filter and the command read the map at different moments. The sweep's verdict for that run counts shift 150 as 19 of 20 seeds. T-868's change sweep moved that timeline and ran it clean, so it is master's own timeline that reaches it.

## What to do

- Find which rule of 14's `CreateZone` refuses the set (play the seed-shift on GitHub to tick 392,400, or read the rule against the tiles) and make `checkCaveStrips` ask the same question, as a player sees the rejected tiles in the zone tool and leaves them out. If the script's question is right and 14 refuses a valid strip, fix 14 and its spec section instead.
- A unit test of the case, and a re-run of `three-years-p4-5` at shift 150.

## Cause

Read without a run. `Zones.validate` (src/systems/buildings/zones.ts) refuses `bad_zone_tiles` for two reasons: a tile that fails `qualifies` (walkable, and for a farm plot a soil, mud or cave loam floor), or a farm plot whose tiles are lit and dark at once (`mixedLight`, 14 § Zones: "all lit or all dark (07)"). The script's filter asked `zoneTileQualifies`, which is `qualifies` itself, and the command is applied in the same call, so the only rule the filter missed is the mixed light. The script builds no lamps (the other writer of the `lit` flag), so the lit tiles were daylight: light spreads `LIGHT_SPREAD` (2) tiles into dug rock from open outdoor ground on the same level, and a strip dug near the hillside or an opening onto the sky takes some of it. 14 refuses correctly; the script was wrong.

## Decision

- **The script asks 14's question.** `cavePlotTiles` (test/scenarios/three_years_economy.ts) keeps the floors that no zone holds, that qualify and that are dark (the raw `lit` flag, the one 14 reads). The cave strips and the first two cave farms (`checkFortressCaveFarm`) use it. Lit tiles are left out rather than zoned apart: a cave crop would not grow on them, and a player would leave them out. A strip with no dark tile is closed with no zone, as one with no qualifying tile already was.
- **14 and its spec are unchanged.** Reading the rule found a real gap in 14 that this case is not: a lamp sets the `lit` flag, and `mixedLight` counts it, so a cave plot partly under a lamp is refused though 07 calls it a cave plot ([T-877](../../work/T-877-farm-plot-lamp-light.md)). And the zone tool shows such a rectangle green and has it refused whole with no reason a player can act on ([T-878](../../work/T-878-zone-tool-mixed-light.md)).
- **The base sweep is T-872's.** Run 47065842145 (branch `t872-base`) sweeps master `d99ec031`, this branch's start, at the default shifts, so this task did not sweep the base again.

## Measured

- Paired sweep: run 47069156647 at `dd1c4e55` against base run 47065842145 at `d99ec031` (master, branch `t872-base`). **0 of 80 timelines moved**; deaths 170.5 → 170.5, living 1052.75 → 1052.75. **Verdict `pass`.** No timeline of master's reaches a mixed strip now: `three-years-p4-5` at shift 150 ran clean on both sides (master's own timeline changed since `2aa750de`), so the re-run shows no rejection, and the unit test carries the case.
- Two seed jobs failed the T-176 invariants on both sides alike, master's own: `sweep (p4-5, 50)`, a Gloam siege loitering over ten days with its goal unreachable ([T-879](../../work/T-879-gloam-siege-loiters-p4-5.md)); `sweep (p4-4, 100)`, a plant job blocked unreachable for 1,900 ticks ([T-880](../../work/T-880-plant-job-unreachable-p4-4.md)).
- CI (`ci.yml`): run 47069313748 at `dd1c4e55`, `success` (e2e: 47 passed).
- Local: typecheck, lint, `strings:check`, `content:check`, `docs:check`, `interface:check`; `test/unit/t875-cave-strip-light.test.ts` (fails on the old script with `CreateZone rejected (bad_zone_tiles)`) and `test/unit/t507-cave-strips.test.ts` pass. No saved state changes (a script change), so the world-hash tests were not needed; 14 is unchanged, so no defence or instrument run.
