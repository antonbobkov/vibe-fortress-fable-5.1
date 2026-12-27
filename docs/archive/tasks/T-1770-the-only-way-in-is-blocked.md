# T-1770 — A rack set in the only doorway shuts half the hall from its drink, and nobody says so

**Closed:** 2026-12-26.

**Source:** [the daily life review](../../../reports/audits/2026-12-26-daily-life-review.md) · **Kind:** idea · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A piece of furniture that blocks walkers (a weapon rack, a chest, a statue, a coffin) may be placed anywhere on a floor, also on the tile inside a room's only doorway. In the halls played by chance a weapon rack went into the doorway of the store rooms. Whoever was on the other side had 80 drinks in the stores and none he could reach. The first word of it is the red line as he lies dying: "{dwarf} is dying of thirst, shut in at …". That is two days late, and it names the dwarf and not the rack.

The tool already says where a caravan could no longer come (`ui.depot.placed_unreachable`). Nothing like it looks at the hall itself.

## What to do (own pick)

1. The building tool, as the ghost is moved: when every tile round the ghost can be walked now and they would fall into two parts without its tile, a yellow line under the cost: "This shuts the way between here and {place}." It may still be placed: a wall is meant to shut a way.
2. When a building that blocks walkers is completed and dwarves on one side of it have no way left to any drink or food in the stores, one alert, once for each building: "The {building} at (x,y,z) shuts the way to the drink: [u] lists who is cut off." It can be clicked to go there.

The second is what saves a hall. The first need not look far: a flood of a few hundred tiles round the ghost is enough, and past that nothing is said.

## Done when

A rack placed in the only doorway of a store room is told within the hour it stands there, by its name and place.

## Decision (2026-12-26)

The build tool already told dwarves sealed in or shut out and, since T-1633, one room shut off; the log told those shut outside. Built on those:

1. **Under the ghost**: the rooms are counted, and said along with the dwarves (who walk out before the rack is built, when the stores stay). With neither, the way out of the hall or the tiles beyond are named.
2. **The alert** (24 § Announcements and the log, Cut off; `src/ui/cut-off.ts`): one line for a rack, a wall, a locked door or hatch, a raised bridge, a closed floodgate or a way dug away, by name and place, asked each game hour from the walker labels. The Units panel puts those cut off first.
3. **Changed from the pick above**: not "once for each building" for ever but once in seven days; "food and drink" each by itself, as a hall may lose one of them; and stores a dwarf can reach, or water for thirst, keep it quiet.
4. **Shut in on purpose** is told by three things: an alert or a raid on the map (doors, hatches, bridges and floodgates wait for its end); stores of their own on the inside; and the same thing shut again within the week of its line. A door locked on one dwarf in a calm hall is told once: the game cannot know, and a dwarf's life hangs on it.
5. **Cost**: nothing in a tick without a closing; 0.4 to 0.9 ms a game hour in halls of 83 to 105 dwarves, 8 to 10 ms while somebody is cut off (the search for water).
