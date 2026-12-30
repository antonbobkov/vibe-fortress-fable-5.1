# T-1869 — No miner is ever proud of a great digging

**Closed:** 2026-12-30.

**Source:** [the last hunt for faults](../../../reports/audits/2026-12-29-faults-last.md) · **Kind:** a promise in the rules that nothing keeps · **Severity:** low · **Size:** S · **Status:** done

15 § Thought types and the thought table promise `finished_big_job`: "We finished a great digging.", +3 for two days, to everyone with Mining, when a dig of 50 tiles or more is done. Its condition asks a finished job for `batchSize`, and no job says one: `JobCompleted` is sent without it (`src/systems/jobs/steps.ts`), and a dig designation keeps no memory of the tiles it was given with. The thought has never come in any hall.

**What the player sees:** nothing. A dwarf's page never has the line.

**To mend, one of two:**

1. Keep the count: the tiles of one order to dig (`Designate`, 50 or more) share a number that goes down as they are dug or let go, and the last of them gives the thought. It is new state in a save, absent for every smaller order.
2. Strike the row from the table and from 15.

The first is recommended: it is a small joy that belongs to the game. It lifts the mood of miners in every hall that digs large rooms, so it wants a look at the mood of the first year before and after.

**Check:** a unit test that marks 50 tiles, digs them and finds the thought on those with Mining, and none for 49; one that cancels some of them. The row dates from before 12-21.

## Changed

- Way 1. The tiles of one order to dig of 50 or more belong together (`TerrainCore.greatDigs`). Each tile leaves when it is dug, or is let go when its order is cancelled, changed or can't be dug. When the last one leaves and at least 50 were really dug, 03 sends `GreatDiggingDone`, and the row in 15 gives the thought to everyone with Mining. A digging that can no longer reach 50 is forgotten.
- The state is saved as `greatDigs` in the terrain part of a save, and is absent while there is none, so old saves load and keep their hash.
- `test/unit/terrain/t1869-great-digging.test.ts`: 50 tiles and 49, some cancelled, too many cancelled, saved half-way.

## Measured

Twelve halls played by the script for three years, before and after (run 52669603560). The interval is the middle 95 of 100 of 10,000 draws of whole halls. One hall of peril 4 (p4-2) fell in Year 2 with the change and is left out of Years 2 and 3.

| | Great diggings a hall | Mood of the grown before | Change of it |
|---|---|---|---|
| Year 1 | 5.2 (4.6 to 5.7) | 61.5 | 0.14 (-0.81 to 1.36) |
| Year 2 | 6.1 (3.6 to 8.6) | 64.1 | 0.63 (-0.34 to 2.25) |
| Year 3 | 4.6 (1.7 to 8.4) | 64.6 | 0.22 (-0.33 to 0.91) |

No rise is shown, and halls differ by more than the thought can give. By reckoning it is small: +3 that fades over two days is three mood-days, so five diggings a year lift a miner's yearly mood by about 0.13 of a point. Nothing else was tuned.
