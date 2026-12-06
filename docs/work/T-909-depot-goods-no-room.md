# T-909 — bars, stone and logs left at the trade depot have no stockpile with room

**Source:** [T-906's work file](../archive/tasks/T-906-depot-haul-backlog.md), its traces 47684325217 (`three-years-p2-6`, shift 100) and 47684327875 (`three-years-p4-4`, shift 150) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-906 raised the hauls of the goods left at the trade depot to the caravan's deadline priority (`clearDepot`), and the bought seed now leaves the depot within days. What still lies there for weeks has no haul job at all: 13 holds it in `noHome` as `full` (`items.haulState`), every stockpile that accepts it being out of room. On T-906's change (run 47638516850), daily, of the goods that had lain at the depot five days or more:

- `three-years-p2-6` at shift 100: 2,253 stack-days of bought bars, 1,437 of the fortress's own stone and 1,419 of its logs (exports returned when a caravan left), 353 of bought logs, all `full`;
- `three-years-p4-4` at shift 150: 2,275 stack-days of bought stone (flux), 1,643 of own stone, 1,227 of bought logs, 1,014 of bought bars, all `full`.

Over that sweep the bought bars lay at the depot a median of 28 days at peril 2 and 12.5 at peril 4 (the 90th percentile 158 and 84), and the parties carried off 167 and 153 units of them there over the four shifts; bought stone 251 at peril 4. At peril 0 the bought seed (bags of it) stays at the depot to the end in most fortresses, 3,047 units over the four shifts, also with no room.

## What to do

- Find which stockpiles take the bars, the flux and the logs once the fortress eats below (`surfaceGoods`, the ore and flux lanes, the fuel store), and what fills them (the mine's stone, the logs of the timber plan).
- Decide the script's answer as a player would: room for the bought goods (a bar store below, a larger surface stockpile, the mine's surplus stone dumped or quarried less), and judge it by a paired sweep with `depot_watch.ts`.
