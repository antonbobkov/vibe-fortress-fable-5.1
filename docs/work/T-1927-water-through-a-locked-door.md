# T-1927 — Water runs through a locked door, and nothing says so

**Source:** [play-test 73](../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** improvement · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What happens

To get mud for a farm in rock one lets water into a room. The lever and the floodgate are clear. I left the gate open for a day. The cellar stood five deep, and the water went on through the locked stone door and up the corridor. By the rules a door does not hold water (04 § Passable for fluid); only a floodgate, a raised bridge or a closed hatch does. I learned it from the flood. A room as deep as that never dries, and there is no pump, so the farm was lost and I dug elsewhere.

![Winter 19: the cellar is a lake, and so is the corridor behind the locked door](../../reports/audits/2026-12-31-playtest-73/05-cellar.webp)

The flood itself is good: looking for a place to drain it I broke into the first cavern. Keep that.

## What could be done

- A door's panel says in one line: "Water runs through it. A floodgate holds water."
- The floodgate's panel says for the open gate how much is enough: "An hour or two leaves mud. A full room does not dry."
- `hint_water` gets the same two sentences if they fit.

A pump is named in 04 as a thing for later. It is not asked for here.

## Done when

Tests hold both lines. A test lets a room of 70 tiles fill for the time the line names, shuts the gate, and finds that the room dries and takes a farm plot. If it does not, the line names another time.
