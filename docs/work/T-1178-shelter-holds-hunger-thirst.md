# T-1178 — A sheltering civilian waits two days with a want-level hunger and thirst

**Source:** [T-1176](../archive/tasks/T-1176-soldiers-frozen-below-hold-mark.md): the T-1155/T-1156 branch's sweep (run 49080672004), `three-years-p4-3` at shift 100 · **Size:** S · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

Brida Boardelve stood `retreat/Retreating` at 27,6,27 from tick 191914 for two days (`dwarf.frozen-2d`) with hunger 80.6, thirst 68 and rest 73.5. 10 § Behavior selection step 2 holds a sheltering civilian's want-level hunger and thirst until critical when nothing inside its shelter serves them, and since T-1128 slowed the needs that is up to two days. T-1151 gave the shelter a hold mark for rest only (sleep on the shelter's floor); hunger and thirst have none. T-1176 gave a soldier's watch a length, which does not reach a civilian in shelter.

## What to do

Decide whether a shelter holds hunger and thirst only to their hold mark (`HOLD_MARK_SHARE`: 67.5), past which the civilian goes out for food or drink by step 2's rules for a critical need (indoors first), or whether the wait to critical is right (the outdoors is where the alert's party is) and the invariant should pass over a sheltering civilian whose shelter has nothing to serve it. Either is a rule change with a paired sweep; include a unit test with a civilian in a shelter with no food or drink inside, watched by the invariant through a three-day hearth alert.

## Decision

2026-12-13, by the builder under the owner's standing "decide without asking" (the owner's lean): **the shelter holds hunger and thirst only to their hold mark.** A want-level hunger or thirst is served from inside the shelter as before; past its hold mark (`HOLD_MARK_SHARE`: 67.5), with nothing inside the shelter to serve it, the civilian goes for food or drink as for a critical need under step 2 (a target that is not `outdoor` first, else wherever it is), outside the remembered danger of step 1 as any noncritical need, and returns to shelter. Past the mark a sheltering dwarf selects again each hour while something it can reach would serve the need, and an errand past the mark goes on through the alert's interrupts as a critical one does. The frozen-dwarf invariant is unchanged, as T-1176 decided for the watch: a dwarf in shelter is still a dwarf whose wants must move, and the other choice (the invariant passing over the shelter) would hide a civilian waiting two days at a thirst of 68 with drink a corridor away. The cost is exposure: a civilian with nothing in its hall walks out about a day sooner than before (17.5 points of thirst at 0.8 an hour), indoors first, so the paired sweep and defence_seeds judge it on raid deaths.
