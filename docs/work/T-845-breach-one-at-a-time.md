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
