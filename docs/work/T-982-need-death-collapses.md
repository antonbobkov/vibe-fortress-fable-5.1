# T-982 — Two peril-4 fortresses lose a dozen or more dwarves to need deaths at the end of Year 3

**Source:** [T-910's work file](../archive/tasks/T-910-items-shut-in-under-furniture.md), its paired sweep (change 47991490325 at `33418bb1` against base 47955861662 at `15636ac4`) and its probe of `three-years-p4-1` at shift 0 (run 48020961671) · **Size:** M · **Needs:** — · **Status:** open

## Why

On T-910's second change sweep two peril-4 timelines had need deaths in a cluster, 38 of the sweep's 46:

- **`three-years-p4-3` at shift 0: the drink ran out.** On day 308 there were 38 dwarves with 118 drinks and no meals in stock. By day 320 there was no drink left: 30 died, logged as `starvation` (thirst 100, drink 0), from day 320 to day 335, with an ambush of 10 on day 320 in between. One dwarf was left. On the base timeline the fortress had died out on day 305.
- **`three-years-p4-1` at shift 0: eight dwarves died together with drink in stock.**
  - On days 312 and 313 eight died of `starvation`, five on the same tick, at thirst 100. Alert calm, 239 drinks in stock.
  - All eight were on level 26 at x 37 to 40, y 3 to 14, which suggests they were shut in.
  - The soil lining had built 30 walls on days 286 and 287, 25 days before.
  - T-910's probe of this timeline shows nothing the site-clearing rule moved near them: stones and a coffin in a tomb row at x 34 to 36 on day 172, an ore on day 316.

On the base timelines this is rare. Over the 13 sweeps of 2026-12-02 to 12-08 that are still downloadable (T-902 to T-912 and T-910's base), need deaths came to 3 to 12 per sweep. Only one seed-shift had five or more: `p2-3` at shift 100, with 7, in 47614814441.

## What to do

- Probe `three-years-p4-1` at shift 0 on the code of `33418bb1` from day 280. Find where the eight dwarves on level 26 were from day 285 and whether they could reach drink and food. If they were shut in, find what walled them in (the soil lining's walls of days 286 and 287, a door, a construction).
- Probe `three-years-p4-3` at shift 0 from day 280. Find why the drink fell from 266 to none at 38 dwarves: the brewer, the plants and the barrels.
- Fix whatever the script or a rule does that a player would not.

## More evidence (T-926's probes, 2026-12-10)

T-926's six-year probes of `three-years-p4-1:4:1` (change 48484445783, base 48484452651 at `a538fbc1`; logs were kept locally only) died mostly of thirst on both sides: 28 of 37 death notes on the change and 26 of 35 on the base. So thirst is the main killer on this seed at peril 4 whatever the trade rule, not a one-off of T-910's timelines.
