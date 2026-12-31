# T-NEW — The Deep breaks a door and the game runs on

**Source:** [hunt for faults](../../reports/audits/2026-12-31-faults-fights-and-deep.md) · **Kind:** a choice · **Severity:** low · **Size:** S · **Needs:** the owner's word · **Status:** open

The Hollow Maw or the magma wyrm begins to strike a locked door. The log says "The south door (granite) is being broken by the Hollow Maw. It will hold for about 2 days." That line is an alert: it flashes, and with the default settings the game does not stop. It stops when the monster comes up, and again when the door is broken. A player at full speed can miss the one or two days in which squads could be sent.

A ram at a wall or a door is an alert of the same kind and does not stop the game either.

**What the days are worth.** Three halls of 51 to 64 dwarves, one of them at three moments, four plays each, a stone door twelve steps from the hearth (run 52921205207). Dead more than without the monster, in eight days: with nobody at the screen 0.9 (0.6 to 1.3) for the Maw and 1.2 (0.5 to 2.4) for the wyrm; with every squad posted behind the door 0.1 (-0.8 to 1.2) and 0.3 (0.1 to 0.7).

**To choose from:**

1. Leave it, as with the ram.
2. The first door that the Deep begins to break stops the game, once for each time it comes; further doors are alerts.

I would take 2. It happens a few times in a long game at most, it is the moment to give orders, and the line names the time left.

**Check:** a test beside `test/unit/threats/t1887-the-deep-behind-a-shut-door.test.ts`: one stop at the first door, none at the second.
