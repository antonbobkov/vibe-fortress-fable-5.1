# T-878 — The zone tool shows a farm rectangle over lit and dark tiles as green, then it is refused whole

**Closed:** 2026-12-03, in 82d7791f, 52d7f1dc.

**Source:** [T-875](T-875-cave-strip-zone-rejected.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

The zone tool marks a tile green when it qualifies (`ZonesPanel.tileOk`, src/ui/panels/zones.ts, through `buildings.zoneTileQualifies`) and submits only those tiles (D-071). But a farm plot must also be all lit or all dark (14 § Zones, 07 § Farm plots), a rule of the whole set: a rectangle dragged across the edge of daylight in a dug chamber (light spreads `LIGHT_SPREAD` tiles into rock from open ground on the level) shows every tile green, and the command is refused whole with "those tiles do not qualify". The player is not told which tiles, or why. The three-year script met the same refusal (T-875).

## What to do

- Decide how the tool keeps a farm plot to one light: for example, keep the tiles that share the light of the drag's first tile and dim the others, or show the refusal as "a farm plot must be all lit or all dark" (a new `reject` reason or string). Record the choice in ui-screens/panels.md (Zones) and 14 § Zones.
- A UI test of a rectangle over both lights.

## Cause

The zone tool's green (`ZonesPanel.tileOk`) is a per-tile test, `buildings.zoneTileQualifies` and no other zone; a farm plot's light is a rule of the whole set (14 § Zones). A rectangle across the edge of daylight showed every tile green, counted them all as qualifying and sent them all, and 14 refused the set whole; the line after the drag gave no reason, since no zone was made.

## Decision

- **The tool keeps one light, chosen by where the drag starts.** For a farm plot, `ZonesPanel.plotLight` takes the crop light of the qualifying tile nearest the drag's first corner (fewest steps along rows and columns, ties to the first in reading order; the corner itself when it qualifies). `ZonesPanel.rectOk` is the rectangle's predicate: `tileOk` and, for a farm plot, that light. The preview (`x` on the other light), the status row's "qualify" count, the submitted `CreateZone`/`ResizeZone` and the line after the drag all use it, so what shows green is what is made.
- **Why this and not a refusal string.** It is the tool's existing contract (D-071: it submits only the tiles that qualify and names the ones left out), so the player gets a working plot from the drag instead of nothing, sees the left-out tiles marked as they draw, and can choose the plot's light by where they begin. The first corner is fixed for the whole drag, so the marks do not flip as the rectangle grows, as a majority rule would. A refusal string would still leave the player to find the light edge by trial.
- **The line after the drag names the other light** as one more reason: "Farm plot #1 made: 9 tiles (9 left out: 9 lit, the plot is dark)." / "… 9 dark, the plot is lit" (`ui.zone.left.lit`, `ui.zone.left.dark`). A drag where no tile qualifies is unchanged: the light is taken from a qualifying tile, so a drag never leaves every tile out for light.
- **Resize** uses the same rule from the resize drag's first corner, since the zone's tiles become exactly the rectangle's.
- **Spec.** 14 § Zones (the zone tool keeps one light, from the first corner) and panels.md § Zones (the marks, the count and the message).

## Measured

One branch for both tasks, `t877-plot-light` at `82d7791f`, from master `9b0edcd9` (base branch `t877-base`).

- Paired sweep: run 47116016908 against base run 47116011763. **0 of 80 timelines moved**; deaths 170.5 → 170.5, living 1052.75 → 1052.75. **Verdict `pass`** (0 noises). The three-year script builds no lamps and drives no zone tool, as expected. Both sides failed the same two seed jobs on the T-176 invariants, master's own: `sweep (p4-5, 50)` (T-879) and `sweep (p4-4, 100)` (T-880).
- Defence (`defence_seeds`): run 47116022753, repelled 6.50 of 8, second rule 6.63 of 8; **verdict `pass`**.
- Instrument: run 47116028934, pooled `| 13 | 8.5 | 9.63 | 151.25 | 9.13 | 0 | 0 | 0 |`; **verdict `pass`**, no bound exceeded.
- CI (`ci.yml`): run 47116034601, `success` (e2e: 47 passed).
- Local: typecheck, lint, `strings:check`, `content:check`, `interface:check`, `docs:check`; `test/unit/buildings/t877-plot-lamp-light.test.ts` (3 tests; all three fail on the old `zones.ts`: the two lamp plots refused `bad_zone_tiles`, the lit-onto-lamp plot taken), `test/unit/ui/t878-zone-tool-plot-light.test.ts` (4 tests), and every unit test that zones a farm plot or drives the zone tool (238 files, `test/unit/ui/` whole, `t875`, `t507`, `t468`, `plants`) pass.
