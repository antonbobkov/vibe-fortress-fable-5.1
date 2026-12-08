# T-NEW — A peril-4 fortress that outlives a late siege starves in its last weeks

**Source:** [T-910's work file](T-910-items-shut-in-under-furniture.md), its paired sweep (change 47991490325 at `33418bb1` against base 47955861662 at `15636ac4`) · **Size:** M · **Needs:** — · **Status:** open

## Why

On T-910's change sweep two peril-4 timelines starved at the end of Year 3, after the timeline had parted from the base's by raids:

- `three-years-p4-3` at shift 0: a raid of 24 on day 301; 5 killed on day 320, then 30 starve from day 320 to day 335, one dwarf left.
- `three-years-p4-1` at shift 0: 8 starve on days 312 and 313, with no raid nearer than day 259 (17) and day 324 (20).

The base sweep had 3 need deaths in all, T-910's first round 5. Need deaths are reported, not guarded (testing-strategy.md § The twenty-seed sweep), but thirty dwarves starving in a fortress that outlived its raids means food that could not be had: behind a locked gate, looted, or the cooks and farmers dead.

## What to do

- Probe `three-years-p4-3` at shift 0 on master with the code of `33418bb1` (or master once T-910 is merged), from day 280: the food in stock and where it lies (larder, surface, depot, behind the second line), the farms and the cooks, the alert and the gate state, and each hungry dwarf's eat job and why it fails.
- If the script keeps the gate locked or its food outside after the siege, have it do what a player would; if a rule holds the food back, say which.
