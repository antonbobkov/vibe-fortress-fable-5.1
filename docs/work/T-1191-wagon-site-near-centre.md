# T-1191 — The wagon lands near the middle of the map, not at its edge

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
- Sweeps: branch sweep 49233567643 paired with base 49162967338 (`5f3057c4`, the same sim code as `9b286f8b`); defence_seeds 49233577755 against 49162969620.
