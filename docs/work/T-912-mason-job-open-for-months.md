# T-912 — The mason's memorial slab job stands open, untaken, for 156 days on `three-years-p4-2`

**Source:** [T-902's work file](../archive/tasks/T-902-mason-stone-out-of-reach.md), the change's six-year probe with `T902_STONE` (run 47691448267, `d76b9ab5` on master `af1d7cb4`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p4-2` at peril 4 the mason's workshop held one job, `make_memorial_slab`, `open` (neither claimed nor blocked), at every daily look from day 370 to day 526. Over those days:

- the stone within the mason's reach went from 16 to none by day 400, as the craftdwarf's stone crafts took it;
- the workshop never said it was blocked;
- on day 526 the job went, and the workshop said `out_of_reach`.

While the workshop holds a job, 12 § Operation starts no other order. A job that nobody holds is given up only for a runnable order ahead of it (`yieldToOrderAhead`) or once it is `blocked` (`dropUnrunnableJob`). So the mason made nothing for five months. T-902's starved test reads the workshop's blocked reason, so it saw nothing until day 526.

The cause is not traced. Since T-567 the workshop's job is held for its assigned worker, the builder (`keepMasonAtWork`). If the builder is in the squad, a patient, or away from his labor, nobody takes the job. The job's slab may also name a dwarf who has since been buried (the script removes such orders, but not their job).

## What to do

- Trace the workshop's assigned worker and what he did on days 370 to 526: `T873_WINDOW=370-526`, `T873_ALL=1`, plus the job's `assignedWorker`. Then fix the script (a mason who is not at the workshop gives it up, as T-567 meant) or the rule (12: a job nobody can take is let go).
- If it is the script, T-902's starved test may also read "a job held open for days with no stone in reach".
