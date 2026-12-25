# T-1576 — The Hearth alert shuts the doors and does not say that the hall is still open elsewhere

**Closed:** 2026-12-24, in 85a1c36b9.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 1 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Wolfgate, raid of Autumn 14, Year 1. The hall had one door, set to Lock on alert. The bedrooms had been dug out through the far side of the hill, and one tile there was a natural ramp, where no wall can stand. A line of walls along that side was placed on the other tiles, and that one tile was left open.

The Hearth alert was raised a day ahead. The panel said "Lock on alert doors shut until Calm", and the door said "Locked now". Sixteen goblins walked in over the ramp and killed three soldiers within four hours, at which point I went back to the save. Some dwarves were still asleep while the goblins were in the hall. Nothing on any screen had said that there was a way in, though the raid itself looks for one and finds it.

## What to do

When the alert is raised (and when a raid is announced under it), ask whether there is a way on foot from outside to the hearth with the alert's doors shut. If there is, one alert line with its place: "The hall still lies open at (82,44,z27): a wall or a door there would shut it." A click goes there. The Threats panel holds the same line while it is true. The place is the last outdoor tile of the way.

Where a tile cannot take a wall because it is a ramp, the refusal could say so and name the cure: remove the ramp, or wall the tile inside it. Today it says "needs a floor or supported open space, something is built here".

## How to reproduce

Load `out/t-playtest-37-saves/B04-raid.deepholm`, press [m] [3] and let it run half a day.

## Done when

A test with a shut door and an open ramp has the line once, at the right tile, and a closed hall has none.

## Decision

- The search starts at the hearth and goes out to the raids' edge, over the walker's steps, with locked doors shut and other doors open, as the raid's own labels have it. An ordinary unlocked door is therefore a way in, and the line names it.
- A Lock on alert door locks only some time after the alert. Until its grace has run it counts as shut, so that the line as the alert is raised tells of what will stay open. After that a door held open by somebody in its doorway is told of.
- The line is not kept in the save. The log asks once as the alert is raised and once as a raid or siege is warned of under it; the Threats panel asks at most once an hour of game time, and only while it is drawn. On B04 (a fortress of year 1) one search takes 5 to 25 ms.
- The place is the last tile under the open sky, or an open door close behind it. The words name the cure for a ramp, a stair and a door.
- A wall refused on a ramp says "cannot stand on a ramp: channel the ramp away first, or build on the tile inside it".
