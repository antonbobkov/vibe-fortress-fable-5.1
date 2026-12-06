# T-905 — A sheltering dwarf at critical thirst walks past the well inside to the drink outside

**Source:** [T-897's work file](../archive/tasks/T-897-ambush-in-the-halls-year-six.md), its trace of `three-years-p4-1` at peril 4 (six-year probe, run 47597196193 at `2e141b81`, days 409 to 411) · **Size:** S · **Needs:** — · **Status:** open

## Why

On day 410 of that timeline the fortress had sheltered eight days from a siege behind the second line. The cistern's well stood in the halls (its steps all done since day 304), and 40 units of drink lay behind the line, yet 17 to 23 dwarves were at critical thirst, and as the line stood open after the look found an ambush they went up through it, past the ambush at the stair's foot, to the 31 units of drink outdoors (the snapshots' `stores`: `drink:out` fell from 31 to 16 while `drink:in` stayed at 40).

10 § Eating and drinking ranks the sources as alcohol in a barrel on a stockpile, then in a barrel elsewhere, then a well, then water, whatever their distance; 10 § Behavior selection step 2 lets a critical need leave the shelter "wherever the food, drink or bed is". So a dwarf at critical thirst takes a barrel outside the shelter, under the alert, over the well a few steps away. T-897 shortened the time the line stands open after a look's find, but any opening of the line (a let-in, a look) meets the same stream.

Two questions:

- Why the 40 units of drink behind the line went undrunk (forbidden, set aside for the Thane's whim, not in a barrel, or out of the walker region): trace it.
- Whether a sheltering dwarf at critical thirst (or hunger) should serve it from inside its shelter first, a well or drink there, before it goes out (as the want-level rule of step 2 already does). That would be a rule change in 10; judge it with a paired sweep.

## What to do

- Re-run the probe's window (`T873_WINDOW=409-411`, `T873_ALL=1`, `T896_WOUNDS=1`) and add each thirsty dwarf's chosen drink target and where it lies.
- Decide the rule (10 § Behavior selection step 2, § Eating and drinking), test it, and measure it.
