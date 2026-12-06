# T-906 — goods bought from a caravan lie at the trade depot for months behind the haulers' backlog

**Source:** [T-901's work file](../archive/tasks/T-901-medical-goods-below.md), its traces 47592917558 and 47591219831 · **Size:** M · **Needs:** — · **Status:** open

## Why

In T-901's first change the three-year script's dressings store took its hauls at the general haul priority (`HAUL_PRIORITY`). The bandages and cloth bought from a caravan then lay at the trade depot, outdoors by the caravan road, with their `haul_to_stockpile` jobs open and unclaimed for months while the fortress's wants set held 100 to 240 items: `three-years-p4-1` at shift 0, 31 cloth from day 188 to day 300; `three-years-p4-3` at shift 0, from day 125 to the end of Year 3, while the store below had room. The parties that reached the gate carried them off there. T-901 raised its own store to the larder's priority; every other good bought (the seed for the seed store, the armour, the steel bars, the flux) still goes at the general one.

## What to do

- Measure the backlog over a sweep: the wants set's size by day, the days a bought good waits at the depot before it is picked up, and what the parties carry off from the depot's tile (`dressings_watch.ts` shows how to read it).
- Decide whether it is the script's to answer (a player raises the stockpiles bought goods go to, or keeps haulers for the depot after a caravan) or 13's (a haul job's choice among hundreds at one priority, nearest first, leaves the far ones for ever: 11 § Assignment does not age a job). Judge any change by a paired sweep.
