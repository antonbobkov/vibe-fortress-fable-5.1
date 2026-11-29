# Measurement: the powder hazards and second uses arena

**Task:** T-830 · **Date:** 2026-11-29 · **Commit examined:** the `t830-powder-hazards` branch on master `0d01ece6` (T-829's merge) · **Kind:** measurement of the powder hazards and the second uses of nitre and brimstone; it set `POWDER_IGNITE_C` (100) · **Source:** [the T-830 work file](../../docs/archive/tasks/T-830-powder-hazards-second-uses.md), the [Deep Powder design](../designs/2026-11-28-deep-powder-and-vaults.html) § 2b, § 4, § 7

## The answer

- **The kitchen goes up.** A powder stockpile two tiles from a kitchen, filled by one hauler with four kegs: **24 of 24** went off at the first delivery, two kegs together (the delivered one and the one in the hauler's arms, chained to a 5×5×3), taking the kitchen, and the hauler and the cook beside it were down in every trial. Three tiles off, **0 of 24**: all four kegs stored (3.96 on average; one trial was still carrying the last at the day's end), nobody hurt.
- **Magma heat.** A keg one tile from a 3×3 magma pool (130 °C) went off **24 of 24**; two tiles off (70 °C), **0 of 24**. The design's 150 °C is never reached beside a pool at these depths, so `POWDER_IGNITE_C` is 100.
- **Chains.** A stockpile set off by heat at its first keg: 1 keg cleared **27** tiles, 3 in a row **75** (the 5×5×3 of three kegs), 10 as five by two **245** (the 7×7×5 cap) and left **2** kegs outside the cap's cube, every trial. A dwarf idling 7 to 10 tiles off was never hurt.
- **A drowned face.** Water let in beside the face when the fuse was lit drowned **23 of 23** packed charges (the 24th misfired while it was packed). Water already standing where the miner kneels spoiled the delivered keg to wet powder, so the charge was never packed (24 of 24; one misfired first).
- **Brimstone salve.** A serious burn that no bandage covers, with a medic, cloth and no bucket to clean it, over 12 days: dressed without salve **20 of 24** were infected and **7** died; dressed with salve **12 of 24** and **2**. An infected cut cleaned with brightleaf was cured in **3.1 days** (20 of 24; 4 died first), with salve in **1.6** (23 of 24; 1 died).
- **Fire arrows.** One fire bolt from a crossbow at a raider on a wooden floor: **23 of 24** hit, the floor caught in about two fires a trial (the hit's and the misses'), and **17** raiders took burns. On a stone floor, **0** fires and **0** burns. Plain bolts on wood: **0** fires.
- **Brimstone Emberbolt.** An iron staff's six bolts at a goblin in a cell did **27.6** damage with brimstone against **45.5** with garnet (0.61, the two thirds of the rows' 12 against 18), at the same hit count (2.1 against 2.2).
- **The three-year sweep does not move: 0 of 80 timelines**, and the instrument passes with T-829's row. See § The sweep.

## What was run

`test/perf/t830_powder_arena.test.ts` (`T830_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t830_powder_arena.test.ts`), 24 trials a variant on the seeds `t830-<variant>-<i>`, the flat test map through the real tick loop, a room dug at z 25.

| Variant | Set-up | Result (24 trials) |
|---|---|---|
| `kitchen2` / `kitchen3` | a 2×2 Powder stockpile 2 or 3 tiles east of a kitchen, 4 kegs across the room, one hauler, a cook beside the kitchen, a day | blasted 24 / 0; kegs in the blast 2; kitchen gone 24 / 0; cook and hauler down 24 / 0; kegs stored 0 / 3.96 |
| `magma1` / `magma2` | a keg 1 or 2 tiles from a 3×3 magma pool sunk a level | 130 °C, blasted 24 / 70 °C, blasted 0 |
| `chain1` / `chain3` / `chain10` | kegs in a stockpile, the first held at 120 °C | one blast each, of 1 / 3 / 4 kegs, 27 / 75 / 245 tiles, 0 / 0 / 2 kegs left |
| `drown_fuse` / `drown_before` | a skill-10 miner packs a 1-keg charge; water at level 2 beside the face when the fuse is lit, or before the packing | drowned 23 (1 misfire) / never packed, the keg spoiled (1 misfire) |
| `burn_plain` / `burn_salve` | a serious burn that does not bleed, medic 10, 4 cloth, no bucket or honey, 2 salve or none, 12 days | infected 20 / 12; dead 7 / 2 |
| `cure_leaf` / `cure_salve` | an infected cut, medic 20, a bucket, 2 brightleaf or 2 salve | cured 20 in 3.09 days (4 dead) / 23 in 1.59 days (1 dead) |
| `arrow_wood` / `arrow_stone` / `plain_wood` | one fire (or plain) bolt at a Gloam warrior on a wooden or stone floor, crossbow 2 to 7 | hit 23 / 22 / 22; fire-arrow lights 2.04 / 0 / 0; target burned 17 / 0 / 0 |
| `bolt_garnet` / `bolt_brimstone` | an iron staff, runecraft 5, six casts at a caged Gloam warrior | damage 45.5 / 27.6 |

## The sweep

The three-year script makes no powder, nitre, salve or fire arrows, so the sweep is a no-change check, paired with a base sweep at master `0d01ece6` by T-819's rule.

- **Paired sweep:** base run 46243608083 at `0d01ece6`, change run 46247743763 at `945ef275` (the code; the later commits change tests and documents only): **0 of 80 timelines moved**, every seed-shift's deaths equal, deaths 132.5 → 132.5 and living 1,108.5 → 1,108.5 pooled, paired verdict **pass**.
- **Annual instrument:** run 46247746461 at `945ef275`: pooled median 13, worst 9.75, second-worst 11.38, living 155.38, wildlife-free 9.63, no extinctions, starved years or need deaths; verdict **pass** (the same row as T-829's).
