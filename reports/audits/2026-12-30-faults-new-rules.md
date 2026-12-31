# A hunt for faults in what was merged from 12-28 to 12-30

**Date:** 2026-12-30 · **Branch:** t-faults-1230 · **Base:** t-batch-next 3cf13401c · **Read:** `git diff bf61c49d7..origin/master -- src`, 69 files, each rule in `docs/` beside its code: raiders and doors that open, the gate and the soldiers below, hauling and cut-off work, the thirst stop, the wargs, great diggings, the minimap, kill orders, the bed too far off, the best healer, the hatch that locks on alert.

## What was found and mended

Each has a test that fails without the mend.

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 1 | Under Hearth alert, a dwarf in a dug room one level under open ground was never sheltered by its locked door: the search went up through the roof into the grass and took it for a way out. He went on working | medium | older (T-753) |
| 2 | The other way about: a room with a ramp up into the open counted as shut, and he waited there for the raiders | medium | older (T-753) |
| 3 | A hatch set to Lock on alert in the floor of a passage: the room at its end counted as shut, though the passage runs on over the hatch into the open | medium, seldom | this week, with the hatch |
| 4 | Raiders waiting before a locked door did not notice when the hall took the door apart. They stood before the open hole until their days were over | medium, seldom | the notice of opened doors is new and left this case out; before it they noticed no door |
| 5 | An open door in the room below counted as a door of the room above | small | older (T-753) |

1, 2, 3 and 5 are one search (`shutRoom` in `src/systems/defense/retreat.ts`), which now steps as a walker does. It is asked only where a dwarf reaches no hearth hall and finds no room behind a door.

Tests: [the shut room](../../test/unit/defense/t753-shelter-from-inside.test.ts) (1, 2, 5), [the hatch](../../test/unit/buildings/hatch-locks-on-alert.test.ts) (3), [the raiders](../../test/unit/threats/t1871-the-hall-opens-a-door.test.ts) (4).

**What the mended search changes in real halls.** The old and the new search were asked about the same dwarves in the same twelve saves, as the alarm begins and 500 ticks on. With the doors set as those halls had them, no dwarf's answer changes. With every door and hatch set to lock, 90 dwarves of the seven play-test saves have a shelter that they were refused before, each on his own tile; a separate walk through the hall found that none of them can come into the open without passing a door. Nobody loses a shelter. So a player who shuts many inner doors will see fewer dwarves at work during an alarm, as 19 says.

## How it was looked for

- Reading, and small halls built for each suspicion.
- Copies of twelve real saves (seven of the 66th play-test, five raids of the long halls), some 1,250 ticks each: every door and hatch set to Lock on alert, up to four kill orders a squad, the alarm raised, lowered and raised again, a door and a hatch taken away under it, and a second game loaded in the middle and played beside the first. No error, no broken rule, and in all twelve both games ended the same. (These were driven by a test, not played by hand.)
- The meetings, each in a hall of its own: soldiers in the cellar while the hatch over it locks; two hatches one over the other; the front door or front hatch taken away while the alarm still waits, with a hearth and with none; two kill orders for goblins under a hatch that has just locked, with one of the two soldiers senseless; that hatch then taken away under the alarm. All did as the rules say, and the line in the Military panel named the right hatch.

## What it costs

Measured on this computer, in use by others at the time.

- **Which soldiers hold which gate.** While doors wait to lock, each look (one in ten ticks, for at most 400) walks the ground beyond them. In two late halls with all 46 and 49 doors and hatches set to lock, a look took 21 to 22 ms with it and 8 ms without. As those halls were saved, with one such door, there is no difference (5 ms). Not mended: only a hall with very many alert doors would see it, as a slight stutter at the start of an alarm.
- **The bed too far off:** at most 1 ms in a tick.
- **The line that says why a kill order is held:** under 1 ms a frame. The first time after the ways through the hall have changed it takes 17 to 56 ms (the search for the locked door, which is older).

## Looked at and sound

- **Raiders:** a door opened, shut again and opened; a door opened and another broken; a bridge; the alarm's end; the clock of their stay. A picked lock counts as opened by the hall as well, which changes nothing for the party that picked it: by the rule it gets no new stay either.
- **Gates:** the memory for one tick, a hatch over a ramp, levers and picklocks on a hatch of the alert, water and a locked hatch.
- **Kill orders:** a target dead, caged or gone; a squad on hold; the standing order stays last; no swapping to and fro.
- **Great diggings:** cancelled, blasted, marked again, saved between the last tile and the telling; saves from before.
- **The warning of a beast that hunts,** hauling's count of what wants room, the place where somebody died, the thirst stop and its save, the healer on the send screen, the depot, stocks, the minimap, the banner.
- **What a sheltering dwarf can be bandaged with:** it already steps as a walker does.

## Seen, and not proven to be faults

- A dwarf who shelters in a room with a hatch in its floor does not work or eat beyond that hatch, though he could walk over it. Docs 10 can be read so.
- A room with a locked door and an open hatch that is not set to lock counts as shut. Docs 19 speaks only of doors that never lock.
- Raiders whose own walk failed do not notice a **wall** that the hall takes down. The rule says so in words.
- When another party picks a lock, raiders waiting elsewhere keep their old clock instead of a new one. Read in the code, not played.

- In the long hall p4-1 a dwarf at a work of inspiration stood on one tile for over 2,400 ticks (day 699), which the halls' own check calls a broken rule. The base has the same, to the tick. Not looked into.

## Twelve halls of nine years

Run 52817726835 beside the base, 52756220690. Dead a hall: 14.1 and 14.1, a change of 0.00 (0.00 to 0.00). Eleven halls end on the same world hash. The twelfth, p4-2, is lost on day 114 on both sides and parts from the base in its last fight, on day 112. Played again without this branch's mends (3cf13401c, run 52868436532) it ends on the same hash as with them, so what moved it was merged after the base was made. The mends therefore changed none of the twelve. That shows that they do no harm there, and not what they do: these halls do not meet the cases above. The ticks of the two runs are not compared, being from different machines.

## Not reached

- The graphical view of a hatch locked by the alarm was read, not looked at.
- No game was played by hand, and the changed panels were not looked at in a browser.
