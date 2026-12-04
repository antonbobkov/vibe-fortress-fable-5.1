# T-890 — `three-years-p4-4` at shift 50 ends with four bedrooms

**Source:** [T-888's work file](../archive/tasks/T-888-gloam-warrior-outlives-party.md), its paired sweep · **Size:** S · **Needs:** — · **Status:** open

## Why

The sweep's seed job `sweep (p4-4, 50)` fails its T-156 witnesses on master: `expected [ 'seven bedrooms (4)' ] to deeply equal []` (runs 47367595047 at master 3e346e0e and 47369698894 at T-888's change; the job's log). The three-year script's fortress on that timeline is alive at the end of Year 3 with four bedrooms, where T-156 asks for at least seven. The same seed-shift passed at 2dd75f5b with T-887 (run 47316012703) and at 9eb165b9 with T-884 (run 47349549796), so one of T-883, T-879 or T-886 moved it, or the timeline only shifted onto a script gap it had all along.

## What to do

- Re-run `sweep (p4-4, 50)` on master (now with T-884 and T-887 too) and see whether it still fails.
- If it does, find why the script stops at four bedrooms on that timeline (dug and not furnished, no beds, rooms lost to a cave-in, fire or breach, or the script never ordering them) and fix the script or the rule, as a player would answer it.
- Keep the witness: seven bedrooms is what the script exists to exercise.
