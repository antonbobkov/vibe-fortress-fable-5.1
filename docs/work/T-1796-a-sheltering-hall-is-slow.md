# T-1796 — A hall that shelters plays slowly

**Source:** the review of 2026-12-26 of trade, farms, animals and people ([report](../../reports/audits/2026-12-26-the-wider-hall-review.md)) · **Kind:** performance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

A save of play-test 51 (`c20b-side-stone-troll`, year 8, the Hearth alert given) takes 110 to 140 ms a tick, on a machine with other work on it. The code before the review took as long.

A profile of 200 ticks puts 87% of the time in one question. Each tick, 10 asks for every sheltering dwarf whether there is urgent work for him (`jobs.hasUrgent`). For each job that may be done inside the shelter, `inputFoundInside` (`src/systems/jobs/board.ts`) searches the hall's goods for what the job lacks. The answer is nearly always no, and it is asked again the next tick.

T-1434 and T-1467 left out the jobs that lie nowhere near the shelter. What is left are the orders of the benches that stand inside it.

One way: keep the answer "not found inside" by job and shelter for as long as no item, reservation or tile has changed in a way the search reads, or by a retry of `BLOCKED_RETRY_TICKS` as a blocked job has it. The second moves world hashes; the first must not.

## Done when

The save plays at less than 30 ms a tick on the same machine, and a test counts the searches of a sheltering hall over ten ticks.
