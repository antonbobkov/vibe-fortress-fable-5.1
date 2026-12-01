# T-845 — A squad behind a gate meets the breach one at a time

**Source:** T-842 ([report](../../reports/audits/2026-11-29-t842-army-against-the-raid.md), § Why the army lost the siege, 2) · **Size:** M (a design call, then a rule and its arena) · **Needs:** — · **Status:** open

## Why

In T-842's army arena twelve Proficient soldiers in steel stand in the yard behind a locked iron gate. When a siege breaks the gate, each soldier that holds a target outside walks into the doorway (16 § Squads, `pursue`). The trollkin and warriors waiting on the three tiles before the door kill it there, one soldier at a time. Against the peril-4 siege of 53 the squad lost all twelve in every one of 24 sieges and killed 3.8 raiders. At Adept (14) it lost all twelve and killed 4.8. Against the peril-2 siege of 42 it lost all twelve in every siege too, and killed 13.8. The doorway, which should favour the side behind it, favours the side in front.

The marksdwarves at a gallery's slits are T-842's answer, and they make the breach rare. But when the gate does break (at peril 4, in 6 of 24 sieges, most of them after the ram was dropped: T-841), the squad behind it is spent for little.

## What to do

- Decide what a squad posted behind a gate does when the gate breaks. The owner declined having a soldier stationed on a door tile hold it against hostile walkers (fun-features § Declined). So the choices lie elsewhere:
  - a `hold` stance the player can set: 16 already has the stance, but no command sets it. A soldier on `hold` strikes what comes beside it and waits at its post, so raiders come through the doorway to the soldiers one at a time;
  - soldiers that do not step onto a door's tile while a hostile stands beside it on the far side;
  - or leave it, and let the gallery be the answer.
- If a rule changes, re-run T-842's arena: `T842_ARENA=1 T842_POST=gate T842_THREATS=p2-siege,p4-siege T842_ARMIES=steel12,steel12+marks`. Also run the sweep paired with its base, and the defence check.

## Decision (the orchestrator, 2026-12-01)

The second option is the default rule: **a soldier does not step onto a door's tile while a hostile stands beside that door on the far side.** It waits beside the doorway on its own side and strikes what comes through, so raiders meet the squad one at a time. It must not become a stalemate: a kill order sends it on, and so does a short, spec'd time with nothing coming through. It must not stop the T-603 sally or a soldier walking out of a gate with no hostile beside it. The `hold` command is added only if wiring it is cheap and natural.

As built (16 § Squads, At a doorway):

- **A doorway** is a built door's tile, or a tile where a door was broken. A broken door is removed (14), so without the second half the rule would never reach the breach it is for. Combat keeps the broken doors' tiles from `DoorBroken` (saved, `CombatState.breaches`).
- **The far side** is the tiles beside the doorway, on its level, that are not beside the soldier. A hostile there counts while conscious, not stealthed and not caged.
- The step a soldier is about to take comes from a new movement-helper read, `nextStep(id)` (22), so the rule applies only when the walk really goes through the doorway. Positioning (station, patrol, follow) never waits.
- **Waiting**: the soldier keeps its target and stands. A hostile that comes beside it (the one in the doorway included) becomes its target, lowest id first.
- **No stalemate**: it goes on when no hostile stands beyond, under its squad's kill order, or after `DOORWAY_WAIT_TICKS` = 100 (two hours, *unmeasured*) at that doorway with nothing beside it. A fight beside it starts the count again. The wait is saved (`CombatState.doorwayWaits`).
- **The arena** ([report](../../reports/audits/2026-12-01-t845-breach-arena.md)): the rule acts, and no soldier walks onto the broken gate. But the squad with no marksdwarves still loses all twelve in every siege. It killed 8.8 raiders where it killed 7.0 at peril 2, and 3.6 where it killed 3.5 at peril 4. With the gallery's marksdwarves the rows move within the noise of the few breaches. The trace shows why: every waiting soldier stacks on the one tile inside the doorway, at half pace for the crowd, and is killed there from the doorway tile. Spreading the wait beside the doorway is the follow-up: [T-NEW-doorway-wait-spreads](T-NEW-doorway-wait-spreads.md). The rule is kept: it costs nothing in the sweep (paired pass, 1.41 noises), the defence check or the instrument, and the spread builds on it.
- **`hold` as a player command: not done here.** It needs a squad-level stance field, a command, a military-panel key and line, strings, keymap and panel docs, and e2e coverage, which is a task of its own: [T-NEW-squad-hold-command](T-NEW-squad-hold-command.md).
