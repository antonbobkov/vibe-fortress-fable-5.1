# T-1528 — Artifacts: the later traits, strongrooms, ruins and the legend

**Closed:** 2026-12-23, in 0b1ccadd8.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** T-1520, T-1522 · **Status:** in progress

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Tasks 13 to 15 of the build plan: the twelve traits and the quirk of the second wave with their auras, the three of the third, the stockpile setting (G8), artifacts in ruins (G10), the legend's lines.

## Decision

Departures from the design:

- **The draw of the type.** Of the types a road lists, only those whose rows can take all of the budget but one point are drawn from, where there are such. Else a carpenter's great idea was a crutch two times in three, and most of its points were lost.
- **Trifling killers.** While a killer could only, or also, be one of a one-point kind, every other trait stands on the list three times for its once (`ART_TRIFLE_ODDS`).
- **Auras** last the hour they are given for and one tick, so that nobody loses one between two givings. Six bearers in a crowd of 200 dwarves cost 0.3 ms, once an hour of the game (a busy machine).
- **Singing** does not count a cavern's monster at home in its band: a stalker asleep in the deep from the first day would have it hum for years.
- **Last stand** is held off by no stun, and its wearer still bleeds to death.
- **Through-shot**: whoever stands beyond the first is hit as a bystander is, at half the chance, friends too.
- **Gem-lucky** draws a gem that grows in the stone dug, by the gems' own counts, not one of the kinds left on the map: that would be a look over every tile of it.
- **Vein-finder** shows the undug tiles of ore and gem on the dug tile's own level.
- **The legend's lines** stand under a heading of their own, *Artifacts*, a line for each gain and loss, the latest twelve. "Made" is one of the gains.

### What the generator makes now

10,000 designs of each of 69 sources and budgets (`ARTIFACT_SHARES=1` with `t1519-artifact-generator.test.ts`). The targets are the design's section 11.

| | wave 1 (T-1519) | waves 1 to 3 | with the two changes to the draw | target |
|---|---|---|---|---|
| designs that lose two points or more, mean | 17.9% | 12.6% | 1.7% | 10% |
| sources and budgets over 10% lost | 28 of 69 | 22 of 69 | 4 of 69 | none |
| designs with a killer of one point | 17% | 8.7% | 4.1% | 5% |
| designs with Hearth-warm, the commonest row | 26.7% | 22.3% | 18.9% | 25% |

The four over 10%: a Hollow vault at 6 (24.7%: its quirk raises it to 7 and more), a clothesmaker's 2 (13.1%), a carpenter's 3 (11.5%), a runesmith's 6 (10.4%). Within its own class of items a row of a small class is still on more than a quarter of its items: a runed robe or a circlet has few rows to choose among, and three traits on one of four rows cannot do otherwise. A carpenter's 5 and 6 are always a bow or a crossbow with a killer: no other row there costs enough.

## Progress

- 2026-12-23, milestone 1: every row of waves 2 and 3 at its seam, `ARTIFACT_WAVE_BUILT` 3, the draw. Tests: `t1528-artifact-later-rows`, `t1519-artifact-generator`. Sweep: skipped (light-testing week).
- 2026-12-23, milestone 2: `SetStockpileArtifacts` and its line in the editor, artifacts in ruins, the legend's lines. Tests: `t1528-artifact-keeping`.
