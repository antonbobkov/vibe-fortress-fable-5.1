# T-1213 — On the three-year fixture an hour saved from the walks goes to idling, not to work

**Source:** [T-1168](../archive/tasks/T-1168-walks-to-needs-pacing.md) (its measurements, Progress) · **Size:** S (a measurement first) · **Status:** open

## Why

T-1168 made a want-level hunger or thirst take the food and drink nearest by the walk. On the pacing probe (days 8–224) that cut the hours a dwarf-day on the way to needs from 5.98 to 5.18 on `pt9-a` and from 5.46 to 4.81 on `three-years-p0-3`, but the work share did not rise: it went from 35.2% to 33.3% and from 32.8% to 29.2%, while `other` (idle, duty, flight) rose from 21.3% to 25.3% and from 23.4% to 29.2%. So on the fixture work is short of jobs, not of hours: a dwarf back from a meal sooner finds nothing to do. The owner's play-test note was that dwarves are seen walking and resting more than working.

## What to do

Split the probe's `other` bucket into idle, duty and flight, and for idle record what the jobs board offered (no open job the dwarf may take, or all claimed). Then decide whether the three-year script under-orders work for its population (a script change, batched), or whether a rule keeps jobs from idle dwarves.

## Tests

The probe's split figures on `pt9-a` and `three-years-p0-3`.
