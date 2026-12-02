# T-869 — Soldiers' equipped weapon and shield lie on the floor (`equip.item-on-floor`)

**Source:** [T-826's work file](../archive/tasks/T-826-siege-breakers-powder-crew.md), its sweep after the merge with master `404d6228` (run 46830013908, `three-years-p4-1` shift 0; traced in run 46899976098) · **Size:** M · **Needs:** — · **Status:** open

## Why

`three-years-p4-1` at shift 0 failed T-176's invariants at tick 366000 (day 306), during the fight at a sapper tunnel's mouth (the day-305 raid's tunnel broke through; its powder crew had begun packing at the gate and set nothing off):

- `equip.item-on-floor (shield/shield)`: creature 50332488 (a dwarf soldier, Modi Veinbrow) still had shield 385877097 (steel) equipped, but the shield had a Position, (26,10,32), and `carriedBy` 0. The dwarf fell unconscious at tick 366052 and bled out at 366162; a thief carried the shield off on day 309.
- `equip.item-on-floor (weapon/short_sword)`: creature 83887391 (a dwarf soldier) had short sword 83886442 equipped, which lay on the floor at the same tile, while another soldier (50332840) was striking with that same sword from tick 365287.

No blast, misfire or fire hit touched either item (the trace logs every event that names the four ids). The base sweep at `37a83c33` (run 46773045487) fails other invariants on other seed-shifts (`p4-5` 50, `p2-5` 0), so these are timeline-dependent faults of the fight, not of the powder crew.

## What to do

- Re-run `three-years-p4-1` at shift 0 on the T-826 branch with `THREE_YEARS_WATCH=385877097,83886442,50332488,83887391` (`measure.yml -f suite=perf -f file=test/perf/three_years_seeds.test.ts -f perf_filter=three-years-p4-1 -f perf_env="THREE_YEARS_SHIFT=0 THREE_YEARS_WATCH=…"`) and find the path that puts an equipped item on the ground without clearing its wearer's `Equipment` (a weapon picked up by another soldier, a drop on unconsciousness or a fall), and the one that lets a second soldier wield it.
- Fix it so an item leaves its wearer's `Equipment` whenever it is dropped or taken by another, with a unit test.
