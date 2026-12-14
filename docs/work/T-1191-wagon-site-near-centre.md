# T-1191 — The wagon lands near the middle of the map, not at its edge

**Source:** the owner's feedback of 2026-12-14 · **Size:** S–M · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

The owner (2026-12-14): "always embark near the edge of the map? Let's choose location close to center". 02 § Arrival step 2 places the wagon on the 3×3 walkable treeless patch nearest the midpoint of the `arrivalEdge`, searching inward `ARRIVAL_SEARCH_DEPTH` (20) tiles, so every fortress starts at the map's edge.

## What to do

Find the wagon site nearest the map's centre instead: the 3×3 walkable treeless surface patch closest to the centre (searching outward in rings), skipping water, cliffs and tiles the river or lake takes; if none within a reach, clear trees as now. Keep arrivals (immigrants, caravans, raids) coming in at the `arrivalEdge` (unchanged). Update 02 § Arrival and its tuning row. A rule change: world hashes of new games change (fixtures loaded from saves do not); run the paired peril sweep (as T-1176 did) and report deaths, frozen dwarves and raid outcomes before vs after; a raid now walks further to reach the wagon, which may matter.

## Spec

`02-systems/02-embark-and-loadout.md` § Arrival, step 2; `ARRIVAL_SEARCH_DEPTH`.
