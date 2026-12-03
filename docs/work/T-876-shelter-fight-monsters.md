# T-876 — A sheltering civilian fights a cavern monster as if it were a party raider

**Source:** [T-871](../archive/tasks/T-871-frozen-fighter-p4-2.md) § Cause (the trace of `three-years-p4-2` at shift 100) · **Size:** S · **Needs:** — · **Status:** open

## Why

10 § Behavior selection, step 1, says a civilian sheltering under the `hearth` alert fights back, rather than fleeing inside its shelter, when "a hostile party member" that has entered its shelter attacks it (T-447). The code (`holdsShelter` in `src/systems/dwarves/brain.ts`) checks only that the attacker has a `Hostile` component, so a cavern monster (party 0, role `cavern_monster`) counts too. In T-871's trace the dwarf, Norna, took up her fight with a cave crawler again this way after the harmless count had ended it once: she was not caught (she was walking to eat), and the shelter rule, not a corner, held her.

## What to do

- Decide whether a cavern monster that enters a shelter is fought there as a raider is (then the spec says so), or whether the civilian flees it within the shelter as from an animal (then `holdsShelter` checks `partyId !== 0`). A crawler is faster than a dwarf and catches it as it flees (T-464), so the two may end the same; a slower monster would differ.
- Measure with a paired sweep if the code changes.
