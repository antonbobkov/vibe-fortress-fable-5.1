# T-1191 — The wagon lands near the middle of the map, not at its edge

**Closed:** 2026-12-14.

**Source:** the owner's feedback of 2026-12-14 · **Size:** S–M · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

The owner (2026-12-14): "always embark near the edge of the map? Let's choose location close to center". 02 § Arrival step 2 places the wagon on the 3×3 walkable treeless patch nearest the midpoint of the `arrivalEdge`, searching inward `ARRIVAL_SEARCH_DEPTH` (20) tiles, so every fortress starts at the map's edge.

## What to do

Find the wagon site nearest the map's centre instead: the 3×3 walkable treeless surface patch closest to the centre (searching outward in rings), skipping water, cliffs and tiles the river or lake takes; if none within a reach, clear trees as now. Keep arrivals (immigrants, caravans, raids) coming in at the `arrivalEdge` (unchanged). Update 02 § Arrival and its tuning row. A rule change: world hashes of new games change (fixtures loaded from saves do not); run the paired peril sweep (as T-1176 did) and report deaths, frozen dwarves and raid outcomes before vs after; a raid now walks further to reach the wagon, which may matter.

## Spec

`02-systems/02-embark-and-loadout.md` § Arrival, step 2; `ARRIVAL_SEARCH_DEPTH`.

## Progress (branch t1191-wagon)

- Rule (02 § Arrival step 2, tuning rows `ARRIVAL_SEARCH_RADIUS` 20 and `ARRIVAL_MAGMA_CLEARANCE` 6, replacing `ARRIVAL_SEARCH_DEPTH`): the clear 3×3 patch nearest the map's centre within the radius, else the nearest patch with trees, felled; a patch has no magma within the clearance and a non-tree tile joined on foot (22's walker labels of the bare map) to a surface tile of the border, each rule dropped in turn when no patch meets it. The party and the animals stand ring by ring round the wagon on tiles joined on foot to its patch. Arrivals (migrants, caravans, raids) still enter at their edges. 03's boneyards keep their band at the arrival edge (`BONEYARD_WAGON_BAND`, now its own 20).
- Probe of 86 maps (14 biomes × relief 0–3, lakes, volcanoes, brooks, rivers, generated worlds): every wagon within 10 tiles of the centre, none needing trees felled, every party joined on foot to the north edge.
- Test `test/unit/embark/t1191-wagon-near-centre.test.ts`: open ground, a lake, a cliff-bound hill, a hill with ramps, a volcano's pipe, woods.
- Fixtures laid out round the edge wagon: the three-year fortress (the sweep) plays the wagon at the centre and anchors its plan at the old edge site (`fortressAnchor`, the old rule in `src/systems/embark/edge-site.ts`); the player-path worlds, `homestead_year`, `hospital_run` and the e2e `full-year` keep the wagon at the edge (`wagonSite`, a scenario's `wagonAtEdge`, the host's `wagonAtEdge`); `tr_dig_room` moved its room; the other e2e specs look for their sites round the wagon, left of the panels (the view is centred on the wagon and a panel covers its right half).
- Sweeps: the first pair (49233567643, 49233577755) was cancelled (the three-year plan hit the new wagon). Branch sweep 49237588421 (`8d10bc87`) paired with base 49162967338 (`5f3057c4`, the same sim code as `9b286f8b`); defence_seeds 49237602343 against 49162969620.
- Sweep 49237588421 against 49162967338, paired verdict pass: deaths 140 → 123 a sweep (-17, -1.33 noises), living at year 3 1303 → 1279 (-24, -0.65 noises); rises in 23 seed-shifts, falls in 31. Set verdict pass, no extinct fortress, need deaths 0.5 a sweep (two at p0-2 shift 150). Year-one wealth over the 80 timelines 26,167 → 24,207 marks a timeline (-7.5%): the script's fortress stays by the edge and the founders fetch the wagon's goods from the centre, some twenty tiles off. Raids 984 → 980, the first raid on the same day in every timeline but `p4-4` (39 → 46–48); outcomes looted 412 → 433, repelled 36 → 34, withdrew 535 → 511. One frozen dwarf (base none): `p2-3` at shift 50, a sheltering civilian `retreat/Retreating` with want-level hunger and thirst, the kind T-1178 works on.
- defence_seeds 49237602343 against 49162969620, both pass: raids turned back 6.88 → 7.13 of 8 a cadence, a soldier killed 7.00 → 6.88, dwarves killed by raids 0.50 → 1.63 a cadence (4 → 13 over the 64 raids), living at the end 39.8 → 36.8 a seed, dwarf deaths 2.14 → 3.02. The defence fortress is the three-year script's, laid out by the edge with the wagon at the centre; not traced, the likely cause is haulers on the open ground between the two when a raid comes.
