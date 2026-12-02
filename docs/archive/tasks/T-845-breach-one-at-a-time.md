# T-845 — A squad behind a gate meets the breach one at a time

**Closed:** 2026-12-01, in f59078c0, f70dcfa8, d888b592, cac1f863, dc93586d, 5cbf2588, 015de90d.

**Source:** T-842 ([report](../../../reports/audits/2026-11-29-t842-army-against-the-raid.md), § Why the army lost the siege, 2) · **Size:** M (a design call, then a rule and its arena) · **Needs:** — · **Status:** open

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

What was built and measured (since reverted):

- **A doorway** is a built door's tile, or a tile where a door was broken. A broken door is removed (14), so without the second half the rule would never reach the breach it is for. Combat keeps the broken doors' tiles from `DoorBroken` (saved, `CombatState.breaches`).
- **When it waits**: one of the next three tiles of its walk (a new movement-helper read, `stepsAhead`, 22) is a doorway that a hostile holds, on it or beside it on the far side. The far side is the tiles beside the doorway that are not on the soldier's side: what a walker reaches from it, near the doorway, without passing it. Positioning (station, patrol, follow) never waits.
- **Where it waits** (the second step, after the first arena): at a place on its side within `DOORWAY_PLACE_TILES` (2) of the doorway, nearest it first, `CROWD_FREE` to a place, in id order. A wait is kept by its doorway, not its next step, so a soldier keeps its place through a fight.
- **What it does**: it keeps its target, strikes what comes beside it (lowest id first), and fights what came through to its side.
- **No stalemate**: it goes on under its squad's kill order, when the doorway is no longer held, or after `DOORWAY_WAIT_TICKS` = 100 (two hours, *unmeasured*) with no hostile on the doorway or beside it. The waits are saved (`CombatState.doorwayWaits`).
- **The arena, first step** ([report](../../../reports/audits/2026-12-01-t845-breach-arena.md)): no soldier walks onto the broken gate, but every waiting soldier stacked on the one tile inside the doorway and was killed there. The squad of twelve was still lost in every siege.
- **The arena, with the spread** ([report](../../../reports/audits/2026-12-01-t845-breach-spread-arena.md)): the soldiers fill the three tiles touching the doorway. 40 of their 48 deaths in the trace are on them.
  - No dwarf is saved: the twelve are still lost in every siege.
  - At peril 2 the siege loses 10.9 raiders where it lost 7.0 (± 0.3), beyond the noise. Most of that is its own archers bleeding out their crowd on the doorway (5.0 where 2.1); the soldiers' own kills rise by about one.
  - At peril 4, and with the gallery's marksdwarves, the rows move within the noise.
- **The sweep** ([report](../../../reports/audits/2026-12-01-t845-breach-spread-arena.md), § The checks).
  - Paired with the given base `5fddca1c`, it reads a cost: deaths +4.75 (1.99 noises), 4 of 80 moved. One of the four is T-859's, which the branch carries from master.
  - Paired with T-859's own sweep (the simulation of master `601ca70a`), it reads trace: deaths +3.5 (1.69 noises), 3 of 80 moved, all at shift 100. Each parts at a party fighting at the gate: ambushes on days 212 (p2-5) and 63 (p2-4), and a raid on day 258 (p4-4).
  - The one death the trace pins on the rule is a soldier killed at the gate in p2-5's ambush; the rest follow from the parted timelines.
  - Defence 7.00 of 8 (master 7.00) and the instrument pass.
- **Decision (the orchestrator, 2026-12-01): reverted, both rules.** They save no dwarf: the twelve are still lost in every siege, and the extra raiders killed mostly die to their own archers. The sweep leans to a cost: +3.5 deaths like for like (1.69 noises), every mover up. The game code is master's again, with no doorway wait, no spread and no `stepsAhead`. 16 § Squads keeps one note of the finding: a breach is lost to the raiders' numbers, not their footwork, and the answer to a siege is the marksdwarves who keep the gate whole (T-842). The two arena reports stay as the evidence.
- **`hold` as a player command: not done here.** It needs a squad-level stance field, a command, a military-panel key and line, strings, keymap and panel docs, and e2e coverage, which is a task of its own: [T-865-squad-hold-command](../../work/T-865-squad-hold-command.md).
