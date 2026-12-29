# T-NEW-a-great-digging — No miner is ever proud of a great digging

**Source:** [the last hunt for faults](../../reports/audits/2026-12-29-faults-last.md) · **Kind:** a promise in the rules that nothing keeps · **Severity:** low · **Size:** S · **Needs:** a word on what counts as one digging · **Status:** open

15 § Thought types and the thought table promise `finished_big_job`: "We finished a great digging.", +3 for two days, to everyone with Mining, when a dig of 50 tiles or more is done. Its condition asks a finished job for `batchSize`, and no job says one: `JobCompleted` is sent without it (`src/systems/jobs/steps.ts`), and a dig designation keeps no memory of the tiles it was given with. The thought has never come in any hall.

**What the player sees:** nothing. A dwarf's page never has the line.

**To mend, one of two:**

1. Keep the count: the tiles of one order to dig (`Designate`, 50 or more) share a number that goes down as they are dug or let go, and the last of them gives the thought. It is new state in a save, absent for every smaller order.
2. Strike the row from the table and from 15.

The first is recommended: it is a small joy that belongs to the game. It lifts the mood of miners in every hall that digs large rooms, so it wants a look at the mood of the first year before and after.

**Check:** a unit test that marks 50 tiles, digs them and finds the thought on those with Mining, and none for 49; one that cancels some of them. The row dates from before 12-21.
