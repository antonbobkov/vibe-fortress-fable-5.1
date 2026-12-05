# T-897 — An ambush springs in the halls and kills thirty in Year 6

**Source:** [T-889's work file](../archive/tasks/T-889-year-six-food-at-seventy.md), the change's six-year probe of `three-years-p4-4` at peril 4 (run 47424565674 at `25b2b00d`) · **Size:** M · **Needs:** — · **Status:** open

## Why

With the seed kept below (T-889) `three-years-p4-4` no longer starves, but on its new timeline an ambush of ten sprang on day 566 on four soldiers on duty outdoors at the gate, and then in the halls: 27 civilians were killed or bled out on days 566 to 568 on the hall level beside the stair's foot (one to seven tiles east of the gate's column, six levels down), and three soldiers at the gate and on the stair, most of them by the ambush's captain. The fortress fell from 33 to 11, and the raid of day 600 killed the rest by day 630 with food and drink in stock. T-596 has the squad hunt an ambush that has sprung indoors; here it took three days and most of the fortress.

## What to do

- Trace day 566 on that timeline (the probe's `T873_WINDOW=565-569` with `T873_ALL=1`, `T827_TRACE=1`): how the ambush reached the halls past the gate and the second line, where the squad was, and why the hunt did not end it.
- Decide whether it is the script's answer (the look before the all-clear, the second line, the hunt indoors) or a rule, and fix it.

## Note from T-896

T-896 traced `three-years-p4-4` at peril 4 on master `3fbed622` (run 47486745938, the six-year probe with `T896_WOUNDS`; no snapshot window). The timeline has moved since `25b2b00d`: day 566 is now a raid of 24 and an ambush of 10 at the gate together, 25 dead, most killed outdoors on the gatehouse's west side where the squad met the raid at the gatehouse stair and the ambush joined it, a few bled out in the shaft; the fortress dies in Year 6 all the same (60 dead: day 566, the siege of day 601, the raid of day 629). No ambush reached the halls past the second line, so this file's question (how an ambush got past the gate and the line) has no case on master. T-896 tried locking the line outright whenever a hostile stood in front of it and dropped it (it shut eighteen civilians of `p4-3` in the shaft with an ambush that had hidden there). What stays open here: a raid with an ambush beside it at the gate, met by the squad at the gatehouse stair (trace day 566 with `T873_WINDOW=565-567`, `T873_ALL=1`, `T890_HOSTILES=1`: who stood outside the gate and why).
