# A hunt for faults where the new rules for fights meet

**Date:** 2027-01-01 · **Branch:** t-faults-0101 · **Base:** af1140567 · **Read:** what changed between d4289f18c and the base under `src/systems/combat`, `src/systems/threats`, the brain and the job board, with the specs 08, 10, 11, 16 and 18.

## What was found and mended

Each has a test that fails without the mend.

| # | What a player saw | How bad |
|---|---|---|
| 1 | Two squads walk in on a cave beast as one party. The second is called off, put on hold or sent on a raid abroad, or a soldier is moved to another squad. The first squad stops in the gallery and waits for them, for up to a day | medium |
| 2 | Soldiers called to a raid abroad were counted as coming to the gathering. Three who stood ready did not set out while three others walked to the depot | medium |
| 3 | A squad goes for a bear by itself, and two of it have no armor and stay at the post, as they should. The others stop some 14 tiles from the bear and wait for the two, while it eats | medium |
| 4 | A medic who drills with such a squad left a patient in the middle of his stitches | medium |
| 5 | A bear is close to a dwarf and the line says "The Red Spears will go if it attacks". Then the squad is put on hold. Nobody will go now, and the game did not stop. The same when the bear was first told of under an alert that has since been lowered | medium: a danger was hidden |
| 6 | The game stopped for a bear "nobody goes to" while a squad was on its way there. The line told the player to send one. It says now "On the way to it: The Red Spears." and does not stop | small |
| 7 | A squad ordered to kill the beast, but locked in, or called to a raid abroad, kept every other squad from going to help | medium, seldom |
| 8 | An order called off and a new one given while the game is paused: the squad took the old gathering for the new one's, and went in one by one | small |
| 9 | Threats: "The siege is over. No goblin raid comes before Day 10" with a raid on its way, a raid here, or a second siege at the gate. The line about a camp taken said the same with a raid on its way | small: untrue |
| 10 | Military: the two who keep the post in 3 were "on the way" | small: untrue |
| 11 | Military: "kill: a bear (2 unarmed go too)" when the two who stay have no weapon. It says now "kill: a bear (2 stay at the post)" | small: untrue |

Tests: [parties](../../test/unit/combat/rules-that-meet.test.ts) (1, 2, 8), [a squad that goes by itself](../../test/unit/combat/beast-aid-meets.test.ts) (3, 4, 10, 11), [the beast at the gate](../../test/unit/combat/t1916-beast-at-the-gate.test.ts) (5, 6, 7), [the quiet after a siege](../../test/unit/ui/siege-rest-line.test.ts) (9).

## True, and filed

- **12. A foe steps out while another is shut in** where nobody can walk to him. The first is forgotten at once instead of after an hour, so the soldiers go to eat and are called again. Seldom. `docs/work/T-1931-one-steps-out-while-another-is-shut-in.md`.

## Looked at and sound

Played in a test:

- **After the beast** the squad is back at its post, and all four had eaten within a day.
- **Members taken out of the squad on the way** go back to their own work. A squad with nobody left forgets the beast.
- **Soldiers of the second squad who die or are knocked senseless on the way in** are not waited for.
- **Save and load.** A squad out for a bear, saved at 1, 3, 6, 40, 150 and 400 ticks, and two squads that gather and walk in on a crawler, saved at 1, 5, 20, 45, 90, 150 and 220 ticks: the same world for 600 ticks, by hash. Older tests cover the quiet after a siege, the Deep at a door and a foe inside the doors.
- **The stop for a beast nobody goes to** comes once, also when the squad goes on hold, off and on again, and once more when the beast has drawn blood.

By reading only:

- **Who wins.** The player's own order comes before a hunt the squad began by itself. An alert calls that hunt off; hold keeps the squad home.
- **A new station** set while the squad is out counts when it comes back.
- **The ten days after a siege** hold back raids alone. Ambushes, thieves, bandits and the Deep are not touched. A save from before the rule has no such days and loads as it is.
- **Healers and a foe who has just stepped out.** A medic on duty is not called to a patient while the foe counts as inside, so she may come up to an hour later. A wound that bleeds is not held up by it.
- **A gathering whose beast dies first** keeps its place and its clock for the next kill in the queue. The rule says so.

## Seen, and not proven to be faults

- A dwarf who keeps the post while his squad is out, and is attacked there, is no guard at his post for the rule that decides what stops the game. So it would stop, where for a guard it need not.
- After a load, a second door broken by the same Hollow-born within a day would stop the game again. What was told is not saved.
- Of a pack that loses a wolf while the squad is on the way, fewer soldiers need full armor. Who goes may change then.

## Not checked

- **How fights go.** No forced ambushes, no sieges fought again and no sweep. The mends touch hunts, a squad that goes for a beast by itself, and words; none touches a fight with raiders. The usual sweep sends nobody at cave beasts and would not have shown them.
- Those who shelter under an alert, together with a foe who has just stepped out.
- The stop for an ambush: read, not played.
- No old saves were loaded, and nothing was looked at in the browser.
