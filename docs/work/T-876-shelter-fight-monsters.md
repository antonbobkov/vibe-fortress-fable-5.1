# T-876 — A sheltering civilian fights a cavern monster as if it were a party raider

**Source:** [T-871](../archive/tasks/T-871-frozen-fighter-p4-2.md) § Cause (the trace of `three-years-p4-2` at shift 100) · **Size:** S · **Needs:** — · **Status:** open

## Why

10 § Behavior selection, step 1, says a civilian sheltering under the `hearth` alert fights back, rather than fleeing inside its shelter, when "a hostile party member" that has entered its shelter attacks it (T-447). The code (`holdsShelter` in `src/systems/dwarves/brain.ts`) checks only that the attacker has a `Hostile` component, so a cavern monster (party 0, role `cavern_monster`) counts too. In T-871's trace the dwarf, Norna, took up her fight with a cave crawler again this way after the harmless count had ended it once: she was not caught (she was walking to eat), and the shelter rule, not a corner, held her.

## What to do

- Decide whether a cavern monster that enters a shelter is fought there as a raider is (then the spec says so), or whether the civilian flees it within the shelter as from an animal (then `holdsShelter` checks `partyId !== 0`). A crawler is faster than a dwarf and catches it as it flees (T-464), so the two may end the same; a slower monster would differ.
- Measure with a paired sweep if the code changes.

## Cause

`holdsShelter` (`src/systems/dwarves/brain.ts`) asked only that the attacker have a `Hostile` component. 10 § Behavior selection step 1 says the shelter rule covers "a hostile party member", the words of T-447's decision ("a civilian in a shelter that a party has entered"). The rule was written for the Gloam captain of T-447, which cut down 46 sheltering civilians who backed away from it inside the hall and never struck it: a hostile of a party never catches a fleeing civilian (10, 16 § Fleeing and morale in combat), so flight inside a shut shelter only let it strike unanswered. A cavern monster (`Hostile.role` `cavern_monster`, party 0) was swept in by the component check.

## Decision

**A cavern monster in the shelter is fled there as anywhere** (10 § Behavior selection step 1); the shelter rule keeps to the hostiles of a party, 10's own list (a thief, a bandit, a raider, the restless dead, the Deep).

- Cavern monsters already have their own rule for when flight ends in a fight, T-464's: a cavern monster at least as fast as the civilian catches it when it bites it fleeing, and the civilian turns and fights; running is no escape from it. Its converse is the design's too: a slower one is outrun. The shelter rule's reason (a foe that never catches leaves fleeing civilians unanswered) does not hold for monsters, because the fast ones catch.
- So nothing changes for a cave crawler (0.21), a blind stalker (0.18), a giant cave spider (0.165) or a vault warden (0.15, a dwarf's own speed): the civilian flees until the first bite and then fights, by the caught rule in place of the shelter rule. Only a troll (0.135) and a magma wyrm (0.12) differ: the civilian now outruns them instead of standing to fight a troll's armour 4 or a wyrm's armour 12 with a pick or its fists, a fight it can hardly win. T-871's give-up (`toothlessFor`) bounds a hopeless fight to 600 ticks either way, but a troll's slam (26) can kill in that time.
- The check is `role !== 'cavern_monster'`, not `partyId !== 0` as the work file suggested: the restless dead (`restless`) and the Hollow-born (`hollow`) also carry `partyId` 0, but 10 counts them hostiles of a party (they never catch), so they stay under the shelter rule. It is the same test that `caughtFleeing` (`dwarves/index.ts`) uses for the other side.
- **With T-871:** the give-up covers a cornered, caught or sheltering fight alike. A crawler fight in a shelter is now a caught fight, given up the same way after 600 ticks of doing no harm; while the civilian has given up, it neither flees nor fights the crawler and cannot be caught by it. After the day the next scan names the crawler again: before, an attack inside the shelter held the civilian to fight at once (Norna's case in T-871, who was walking, not fleeing); now it flees and is caught at the first bite. Same end, one bite later.
- Chosen over keeping the code and widening the spec to "any hostile": it would make civilians stand to trolls and wyrms bare-handed in the hall, against the speed rule 10 and 16 already give for monsters.

Spec: 10 § Behavior selection step 1 names the party hostiles and says how a cavern monster in the shelter is met. Test: `test/unit/dwarves/t876-shelter-flees-monsters.test.ts` (a troll is outrun; a crawler is fled until it catches the civilian, then fought; the restless dead are still fought). The first two fail on the old code (0 ticks of flight).

## Measurements

- **Paired sweep** (`npm run sweep:compare -- 47110983410 47110988606`; base `t876-base` at `1b113b34`, change `8941ed0c`): 0 of 80 timelines moved. Deaths 170.5 → 170.5, living 1052.75 → 1052.75. **Paired verdict: pass.** No sweep timeline has a civilian sheltering from a troll or a wyrm, and its crawler fights in a shelter end the same by the caught rule. Both sweeps fail the same two invariants, identically, so they are master's: `three-years-p4-4` at shift 100 (`job.unreachable-anchor-beside`, a plant job on a plot tile that is no longer floor) and `three-years-p4-5` at shift 50 (`party.active-over-10d`, a siege loitering with its goal unreachable). Both are follow-ups ([T-NEW-p4-4-plant-anchor-beside.md](T-NEW-p4-4-plant-anchor-beside.md), [T-NEW-p4-5-siege-loiters-10-days.md](T-NEW-p4-5-siege-loiters-10-days.md)).
- **Defence** (measure run 47110994374, `suite=defence_seeds`): **pass**, 6.50 of 8 seeds turn every raid back on the mean over the cadences (as on master after T-871). Read from the run's own `defence-verdict` job, which runs `defence_year_seeds_verdict.test.ts` over the same artifacts: downloading them locally failed (GitHub artifact egress over the account limit, HTTP 503).
- **Instrument** (measure run 47111000200): **Verdict: pass.** Bounds exceeded: none; worsened together: none.
- **CI** (`ci.yml` run 47111005110): green, e2e 47 passed.
