# T-1767 — A room with a view on the cavern counts as unfinished

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 7 · **Kind:** idea · **Severity:** medium: one wants to build it and is fined for it · **Size:** S to M · **Needs:** best together with T-1756 (the waterfall), the same rule of rooms · **Status:** open

## What was seen

Autumn 5, Year 3: a dining hall in cavern two's wall, with one side open to the wood of mushrooms, its tables and chairs of lanternwood. The finest room I have built in this game. The panel: "Not enclosed: 7 open border tiles … enclose it for x1.5".

Nobody who ate there had a word for it.

![The dining hall](../../../reports/audits/2026-12-26-playtest-53/4-a-room-with-a-view.webp)

## Cause

`enclosed` (14 § Rooms and quality) wants a wall, door, hatch or fortification on every border tile. A view is a gap.

## What to do (own pick)

- **Border tiles that are open cavern do not break the enclosure**, when the room stands at least one level above the cavern's ground, or a fence, slit or glass wall fills them. Fair, because it is then a balcony and not a way in.
- **A thought for him who eats or idles there**, once a season: "I ate my supper over the shining wood." With the grove in sight a stronger one, and a felled grove takes it away again. That gives the grove a use besides timber, and makes felling it a choice.
- **No points for the room itself**, as T-1756 has it.

## How to reproduce

`A20-room-with-a-view` in `out/t-playtest-53-saves/`, dining hall #2, z12.

## Done when

That room, with a fence or slits along its open side, counts as enclosed, and its guests speak of it.

## Decision

- An open tile of a cavern on a room's border closes it when there is a drop under it: a level or more, and no ramp. Level with the cavern's ground the side stays open, as a way in.
- There is no fence in the game to build in a hall. Slits, walls of glass and doors close a side already, and the thought comes through slits and glass too.
- Four thoughts, once a season for each dwarf, in dining and hearth halls: at a meal and idle, for the deep (+3, two days) and for the grove in sight (+6, four days). "In sight" is a straight line to a standing tree at or under the hall's level, within 24 tiles. A felled grove is seen from nowhere, so the stronger thoughts end with it; a thought already had runs its days.
- No points for the room itself; the panel says "Enclosed, with a view over the cavern".
- In the save the hall's seven open tiles come down to one, the doorway at (44,45,z12) that has no door in it. A door there closes it. The grove there has three trees left, behind rock and out of sight, so its guests have the plainer lines.
