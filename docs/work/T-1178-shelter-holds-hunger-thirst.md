# T-1178 — A sheltering civilian waits two days with a want-level hunger and thirst

**Source:** [T-1176](../archive/tasks/T-1176-soldiers-frozen-below-hold-mark.md): the T-1155/T-1156 branch's sweep (run 49080672004), `three-years-p4-3` at shift 100 · **Size:** S · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

Brida Boardelve stood `retreat/Retreating` at 27,6,27 from tick 191914 for two days (`dwarf.frozen-2d`) with hunger 80.6, thirst 68 and rest 73.5. 10 § Behavior selection step 2 holds a sheltering civilian's want-level hunger and thirst until critical when nothing inside its shelter serves them, and since T-1128 slowed the needs that is up to two days. T-1151 gave the shelter a hold mark for rest only (sleep on the shelter's floor); hunger and thirst have none. T-1176 gave a soldier's watch a length, which does not reach a civilian in shelter.

## What to do

Decide whether a shelter holds hunger and thirst only to their hold mark (`HOLD_MARK_SHARE`: 67.5), past which the civilian goes out for food or drink by step 2's rules for a critical need (indoors first), or whether the wait to critical is right (the outdoors is where the alert's party is) and the invariant should pass over a sheltering civilian whose shelter has nothing to serve it. Either is a rule change with a paired sweep; include a unit test with a civilian in a shelter with no food or drink inside, watched by the invariant through a three-day hearth alert.
