# T-1927 — Water runs through a locked door, and nothing says so

**Closed:** 2027-01-01.

**Source:** [play-test 73](../../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** improvement · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

## What happens

To get mud for a farm in rock one lets water into a room. The lever and the floodgate are clear. I left the gate open for a day. The cellar stood five deep, and the water went on through the locked stone door and up the corridor. By the rules a door does not hold water (04 § Passable for fluid); only a floodgate, a raised bridge or a closed hatch does. I learned it from the flood. A room as deep as that never dries, and there is no pump, so the farm was lost and I dug elsewhere.

![Winter 19: the cellar is a lake, and so is the corridor behind the locked door](../../../reports/audits/2026-12-31-playtest-73/05-cellar.webp)

The flood itself is good: looking for a place to drain it I broke into the first cavern. Keep that.

## What could be done

- A door's panel says in one line: "Water runs through it. A floodgate holds water."
- The floodgate's panel says for the open gate how much is enough: "An hour or two leaves mud. A full room does not dry."
- `hint_water` gets the same two sentences if they fit.

A pump is named in 04 as a thing for later. It is not asked for here.

## Done when

Tests hold both lines. A test lets a room of 70 tiles fill for the time the line names, shuts the gate, and finds that the room dries and takes a farm plot. If it does not, the line names another time.

## Built

- A door's panel: "Water runs through it. A floodgate holds water."
- A floodgate's panel: "Mud for a farm: let water into the room for about an hour per 10 tiles, then shut it. Deep water does not dry up."
- `hint_water` and Help say that a door does not hold water and a floodgate does.

## Measured

Rooms of 12 to 130 tiles, a short tunnel, a body of water a full tile above the room's floor, three seeds. How much of the floor is mud:

| open for | 20 tiles | 70 tiles |
|---|---|---|
| one hour | | 17 to 24 tiles of 70 |
| two hours | 100% | 32 to 43 tiles of 70 |
| an hour per 10 tiles | 100% | 97 to 100% |

- At an hour per 10 tiles no tile of any room is deep, and 88 to 100% of the floor is mud. At an hour and a quarter up to 30% of it is deep, at an hour and a half up to 75%. After 12 hours nearly all is deep, after a day it is a lake, and 14 days later still.
- So "an hour or two", as proposed above, is right for 20 tiles and far too little for 70.
- **The room does not dry.** A shallow film stays. It does no harm: a plot takes every muddy tile and a dwarf plants it, which a test holds for both sizes.
- **A long way in takes longer.** With 16 or 17 tiles of tunnel, or from a pond one deep on the room's own level, the same time leaves 28 to 90% mud. The gate can be opened again.
