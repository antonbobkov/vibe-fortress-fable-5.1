# T-899 — The shut-out alert is lifted and raised again every watch

**Source:** [T-895's work file](../archive/tasks/T-895-p4-2-chest-no-work-tile.md) (probe runs 47479117755 and 47480574352, `three-years-p4-2` at shift 0) · **Size:** S · **Needs:** — · **Status:** open

## Why

The three-year script lifts an alert that has shut every dwarf out of the halls (T-363; once the second line stands, nobody is in the walker region of the tile behind it) and "raises it again for a danger only once a dwarf has gone below ground". Its test for that in `checkFortressDefense` (`positions.some((p) => p.z < state.z && (!line || p.z <= state.hallZ))`) reads depth, not the line: a dwarf at `hallZ` in front of the line (the stair's foot), or in a part of the halls cut off from the tile behind the line, clears `shutOut` on the next watch. With a raid still on the map the alert is raised, the line locks, the dwarves are read as shut out, the alert is lifted, and so on every 20 ticks: on p4-2 at shift 0 (master `6dd351b2`) it flipped from tick 387,320 for days, each raise locking the line again and calling the squad.

## What to do

- Clear `shutOut` only once a dwarf is behind the line by place (not `inFrontOfLine`), so the alert stays down while everyone stays where they are.
- A unit test with the only dwarf at the stair's foot and a raid on the map: the alert is lifted once and stays lifted.
