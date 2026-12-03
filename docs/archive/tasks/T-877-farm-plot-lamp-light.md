# T-877 — 14's mixed-light refusal reads lamp light as daylight, so a cave plot partly under a lamp is refused

**Closed:** 2026-12-03, in 82d7791f, 52d7f1dc.

**Source:** [T-875](T-875-cave-strip-zone-rejected.md), reading 14's `CreateZone` validation · **Size:** S · **Needs:** — · **Status:** open

## Why

14 § Zones: "A farm plot's tiles must also be all lit or all dark (07)." 07 § Farm plots decides a plot's kind by crop light: `buildings.cropLitAt`, which under a lamp's 3×3 reads the light bit recorded before the lamp (14 § Special buildings: "lamps do not make dark crops sunlit"). But a built lamp sets the tile's `lit` flag (`Buildings.noteSpecial`, src/systems/buildings/build.ts), and `Zones.mixedLight` (src/systems/buildings/zones.ts) counts the raw `lit` flag.

So a dark plot larger than a lamp's 3×3, with a lamp over part of it (a cave plot that 07 calls `cave`, the player's glowcap corner), is refused whole as `bad_zone_tiles`; a plot drawn over a lamp alone is taken. The reverse also slips through: a sunlit plot that runs onto dark tiles under a lamp is taken by 14 and is `mixed` to 07, so no crop can be set on it. The three-year script builds no lamps, so its timelines do not reach this.

## What to do

- `mixedLight` reads `host.cropLitAt` (the same light 07's `plotKindOf` reads), falling back to the flag when the host has none; the same for `ResizeZone`.
- A unit test: a 5×3 dark plot with a lamp at one end is taken and is a `cave` plot; a lit plot running onto lamp-lit dark tiles is refused.
- 14 § Zones names crop light in the farm plot rule. Defence and instrument as for a 14 change; the sweep should not move.

## Cause

As the work file says: `Zones.mixedLight` counted the raw `lit` flag, which a built lamp sets over its 3×3 (`Buildings.noteSpecial`), while 07's `plotKindOf` and `SetPlotCrop` read crop light (`buildings.cropLitAt`, the light bit recorded before the lamp). So 14 and 07 disagreed on a plot under part of a lamp: a dark plot partly under one was refused whole, and a sunlit plot running onto dark tiles under one was taken and was `mixed` to 07.

## Decision

- **14 asks 07's question.** `ZoneStore.cropLit` reads `host.cropLitAt` (falling back to the `lit` flag for a host without one); `mixedLight` counts it, for `CreateZone` and `ResizeZone` alike, and `SetZoneSetting`'s `crop per season` reads the plot kind through the same helper. Nothing else of 14 reads the flag for a zone.
- **The three-year script asks it too.** `cavePlotTiles` (T-875) keeps the dark tiles by `buildings.cropLitAt` rather than the flag, so it stays 14's question; the script builds no lamps, so this changes none of its timelines.
- **Spec.** 14 § Zones names crop light (`buildings.cropLitAt`) in the farm plot rule; 07 § Farm plots says a plot's kind is read by crop light, as `plotKindOf` already did.

## Measured

One branch for both tasks, `t877-plot-light` at `82d7791f`, from master `9b0edcd9` (base branch `t877-base`).

- Paired sweep: run 47116016908 against base run 47116011763. **0 of 80 timelines moved**; deaths 170.5 → 170.5, living 1052.75 → 1052.75. **Verdict `pass`** (0 noises). The three-year script builds no lamps and drives no zone tool, as expected. Both sides failed the same two seed jobs on the T-176 invariants, master's own: `sweep (p4-5, 50)` (T-879) and `sweep (p4-4, 100)` (T-880).
- Defence (`defence_seeds`): run 47116022753, repelled 6.50 of 8, second rule 6.63 of 8; **verdict `pass`**.
- Instrument: run 47116028934, pooled `| 13 | 8.5 | 9.63 | 151.25 | 9.13 | 0 | 0 | 0 |`; **verdict `pass`**, no bound exceeded.
- CI (`ci.yml`): run 47116034601, `success` (e2e: 47 passed).
- Local: typecheck, lint, `strings:check`, `content:check`, `interface:check`, `docs:check`; `test/unit/buildings/t877-plot-lamp-light.test.ts` (3 tests; all three fail on the old `zones.ts`: the two lamp plots refused `bad_zone_tiles`, the lit-onto-lamp plot taken), `test/unit/ui/t878-zone-tool-plot-light.test.ts` (4 tests), and every unit test that zones a farm plot or drives the zone tool (238 files, `test/unit/ui/` whole, `t875`, `t507`, `t468`, `plants`) pass.
