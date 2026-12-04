# T-885 — A stair shaft blown open cannot be put back

**Closed:** 2026-12-04, in efc8845e, fda931d8.

**Source:** [T-873's work file](T-873-breakers-p4-six-year-cost.md), the six-year probe's trace of `three-years-p4-4` at peril 4 (runs 47058037670, 47058482617 and 47092787246, master `9dddc3b5`'s timeline) · **Size:** M · **Needs:** — · **Status:** open

## Why

On day 621 of `three-years-p4-4` (every siege-breaker row on) a raid and a siege that had come down the gate's stair shaft through a sapper's tunnel loitered on the tile nearest the hearth they could reach: two tiles from it, one level above the hall (the second line held them out of the hall level). The siege's powder porter stood there with two kegs, and 13's powder hazard set them off: the hearth is a fire within `POWDER_FIRE_RADIUS` on the level below. The great charge's 5×5×3 cube killed 67 Gloam and blew the shaft's stair tiles three and four levels down to open air. No dwarf climbed above the fifth level again; the 18 left starved on days 670 and 671 with 160 drink out of reach above. An earlier raid's single keg had already left a 3×3 crater on the same tile.

Two things meet here:

- **Powder goes off through solid rock.** `nearFire` reads a fire on the levels above and below with no regard to the floor between, so a Gloam carrying kegs to the tile over the hearth hall blows up. It is what 03 § Blasting, the hazards says, and it is a fine goofy outcome (`docs/fun-features.md`), but the tile over the hearth is where every party that cannot reach the hall loiters.
- **The shaft cannot be rebuilt.** 14 § Constructions puts an up/down or down stair only on a floor with open air under it, and a pick carves stairs only into natural tiles (03 § Tile transitions), so a stair column blown open across two levels cannot be put back where it was. The three-year script does not dig a new way either. [T-872](T-872-gatehouse-lost-to-breakers.md) is the same failure at the gatehouse tile.

## What to do

- Decide whether carried powder should go off through a solid floor or wall (the fire's tile and the powder's must share air, or a level apart only through open air or stairs), and whether stairs may be constructed in open air (as a floor is, on support). Record the decision in 03 and 14 with a unit test.
- Whatever the rules, the three-year script answers a cut shaft as a player would: once the hall and the gatehouse are of different walker regions with the alert Calm, it digs or builds a way back up and logs it.
- Re-run the six-year probe's `three-years-p4-4:4:1` case.

## Cause (the agent, 2026-12-03)

- **The script's layout puts the loiter tile two tiles from the hearth.** The gate's stair runs down column (cx+6, cy+6) to the hall level; the hearth stands at (cx+10, cy+6) in the hearth hall east of the stair's foot. A party held out of the hall by the second line stands in a tunnel a level above the hall, two tiles from the hearth with rock between. The old rule (Chebyshev 2, one level up or down, no regard to what lies between) set its kegs off there.
- **The great charge's cube** (5×5, three levels standing on the loiter tile's level) reaches the shaft's column two tiles west: the shaft's level of the charge kept its way down as `stairs_down` (03 § Blasting), and the two levels above it opened, with every tile beside them inside the cube open too.
- **T-872's placement already covered the stair; its stand tile did not.** Since T-872 a down or up/down stair goes on an open tile over a stair, so the lowest open level of the shaft (over the stair down the blast left) took a stair's placement, and the script's `keepGateGround` places it. But a stair on an open tile was built only *from beside it*, on its own level, and inside the cube nothing beside the shaft could be stood on; the rock outside it cannot either. The build stayed `unreachable` for good, and nothing else gave a way up: a pick carves stairs only from the level above or beside (03 § Digging as a job), so a fortress shut below rock cannot dig upward.

## Decisions (the agent, 2026-12-03)

- **Solid rock shields powder from a fire** (03 § Blasting, the hazards; `nearFire` in `terrain/powder.ts`). A fire *reaches* powder within `POWDER_FIRE_RADIUS` (Chebyshev, its level and the next up and down, as before) only through air. On its level: a walk of at most `POWDER_FIRE_RADIUS` steps between 8-neighbours with no solid tile (a wall, natural, built or glass, or a boulder) between them. A level apart: an *opening* on the upper of the two levels (open, `stairs_down` or `stairs_updown`, over a tile that is not solid) within the radius of both; the powder's own tile counts. Why: the goofy outcome stays where it is fair (a keg stockpiled beside the kitchen, a hauler carrying past the forge, a porter on a stair down over the forge's level or beside a channel over it all still go up, and `docs/fun-features.md` keeps them), but a spark does not pass through a rock ceiling or a hall's rock wall. The tile over the hearth was where every party that could not reach the hall loitered, so the old rule was a trap only a powder party falls into and the player cannot see or answer. A door, a fortification and buildings do not shield: the rule reads terrain only, as the old one did, and one rule serves 13's lying and carried powder, 03's charges, 19's blast traps and 24's stockpile warning.
- **A stair on an open tile over a stair is also built from the stair under it** (14 § Constructions; the buildings producer's `extraStandTiles`; `jobs.md`). Its builder stands on the stair below and reaches up, as a miner carving a stair stands on the stair above (D-058). So a shaft blown open with nothing beside it is built again from below, level by level: the stair over the stair down, the stair down re-carved to lead both ways, the next level from the new stair. Why this and not stairs on any supported open tile: the placement rule was already right (T-872: a stair stands on the stair under it or on a floor); what was missing was a place to build it from. A stair held only from the side over open air would lead nowhere a dwarf could step onto, and a floor already builds that way. Carving upward through rock from below is not added: it would be a wider change to every stairwell's miner (its stand tiles), and the blasted shaft does not need it. It is filed as a follow-up.
- **The three-year script answers a cut shaft and logs it** (`answerCutWay`, after `keepGateGround`). Once the gate has stood, it compares the walker regions of the stair's foot and the stair's top; when they part under a calm alert it notes `three_years_way_cut` with the shaft's tiles from top to foot, and when they join again `three_years_way_restored` with the days it took. The way back is built by `keepGateGround` as before (a stair on each open level over a stair, `KIT_FIRST`; the stair under it re-carved), which now gets built. A cut that the shaft's upkeep has nothing to put back for (no level of it open, a floor or a stair down below the top) is noted `three_years_way_cut_unanswered`, for a trace to find. The function reads only and sends no command, so it moves no timeline.

## Measurements

- **Six-year probe `three-years-p4-4:4:1` on master's timeline** (`test/perf/t827_six_year_probe.test.ts`): base 44ef9ecc (run 47242423082) and the change efc8845e (run 47244307426) play the same timeline, year by year: 51 dead, the fortress gone in Year 5 (living 17, 26, 19, 1, 0, 0). Master's timeline no longer reaches the day-621 blast, so this case does not exercise the fix.
- **The faulting timeline replayed** (master `9dddc3b5`, T-873's trace, with T-872's two code commits cherry-picked so the shaft's placement exists; helper branches, not for merging):

  | Branch | Run | Year 5 / Year 6 deaths | Living at the end | Starvation deaths | What happened on day 621 |
  |---|---|---|---|---|---|
  | `t885-repro-base` (no T-885) | 47281150949 | 15 / 26 | 0 | 36 | the porter's kegs blew over the hearth; the stair at (26,6,28) was placed and never built |
  | `t885-repro-stair` (the stand tile and the script's log, powder as before) | 47281158667 | 15 / 22 | 4 | 0 | the same blast; `three_years_way_cut` day 622 (shaft `>XX  ><`), stairs at z 28 and 29 built and z 27 re-carved, `three_years_way_restored` day 624, two days |
  | `t885-repro` (all of T-885) | 47281155203 | 14 / 13 | 14 | 0 | no blast: rock shields the porter over the hearth |

  Years 1 to 4 are the same on all three. The figures count hostiles' deaths too; the starvation column is the fortress's.
- **Paired sweep**: change 47244303172 (efc8845e) against base 47241578083 (44ef9ecc, branch `t885-base`): **0 of 80 timelines moved**, deaths 170.5 → 170.5, living 1052.75 → 1052.75; verdict pass. The jobs `sweep (p4-5, 50)` and `sweep (p4-4, 100)` failed in both sweeps (master's own, T-879 and T-880).
- **Defence** (8 seeds, run 47244311899, `defence-verdict`): pass, 6.50 of 8 raids turned back, a soldier killed in 6.63 of 8 (mean over the cadences).
- **Instrument** 47244315680: pass, pooled median 13, worst 9.63, living 151.88, wildlife-free 9.38 (reference 13, 8.5, 151.25, 9.13).
- **CI** 47244319870 at efc8845e: green, e2e 47 passed.
