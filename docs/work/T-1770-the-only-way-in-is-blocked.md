# T-1770 — A rack set in the only doorway shuts half the hall from its drink, and nobody says so

**Source:** [the daily life review](../../reports/audits/2026-12-26-daily-life-review.md) · **Kind:** idea · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A piece of furniture that blocks walkers (a weapon rack, a chest, a statue, a coffin) may be placed anywhere on a floor, also on the tile inside a room's only doorway. In the halls played by chance a weapon rack went into the doorway of the store rooms. Whoever was on the other side had 80 drinks in the stores and none he could reach. The first word of it is the red line as he lies dying: "{dwarf} is dying of thirst, shut in at …". That is two days late, and it names the dwarf and not the rack.

The tool already says where a caravan could no longer come (`ui.depot.placed_unreachable`). Nothing like it looks at the hall itself.

## What to do (own pick)

1. The building tool, as the ghost is moved: when every tile round the ghost can be walked now and they would fall into two parts without its tile, a yellow line under the cost: "This shuts the way between here and {place}." It may still be placed: a wall is meant to shut a way.
2. When a building that blocks walkers is completed and dwarves on one side of it have no way left to any drink or food in the stores, one alert, once for each building: "The {building} at (x,y,z) shuts the way to the drink: [u] lists who is cut off." It can be clicked to go there.

The second is what saves a hall. The first need not look far: a flood of a few hundred tiles round the ghost is enough, and past that nothing is said.

## Done when

A rack placed in the only doorway of a store room is told within the hour it stands there, by its name and place.
