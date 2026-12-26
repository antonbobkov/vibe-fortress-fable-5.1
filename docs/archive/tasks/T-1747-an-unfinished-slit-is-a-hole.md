# T-1747 — An unfinished slit is a hole, and the alert sends its builder away

**Closed:** 2026-12-26.

**Source:** [play-test 52](../../../reports/audits/2026-12-26-playtest-52.md), finding 3 · **Kind:** fault of telling · **Severity:** medium: it cost the whole hall in four tries of eight · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

With a day until the siege I dug a gallery beside the passage and planned three fortifications in its wall. At the alarm two stood, and the third was a scaffold. A scaffold can be walked through. The Hearth alert sent the builder to the hearth, and forty goblins came in by it. Dwarves left of 28 in eight tries: 22, 13, 15, 0 and 0, 0, 14, 0.

The log said "The hall still lies open at (46,51,z27), by the east door (rhyolite): lock it, or set it to Lock on alert." That is true and would have saved us. But it names a door that had stood open for two years, with a locked one behind it, and not the hole that was new.

## Cause

- `openHallSaid` (`src/ui/open-hall.ts:19`) words the first tile of the way in: a door, a ramp, a stair or a plain hole. It knows no building site.
- Under the Hearth alert a civilian takes only work inside the shelter (`src/systems/jobs/board.ts:1346`), and the slit was outside it.

## How to reproduce

`E-done` in `out/t-playtest-52-saves/`: Hearth alert, run eight hours. The site is at (45,49,z27).

## What to do (own pick)

1. If the way in leads through the site of a wall, a door or a fortification, name the site first: "The hall lies open at (45,49,z27): the fortification there is not finished."
2. A button or a key on that line that lets its builder finish before he shelters, while no raider is near. Or let civilians finish such a site by themselves until the party has arrived.

## Done when

In `E-done` the alert names the unfinished slit.

## Decision

- **Named, not finished and not barred.** The way in is told by the first unfinished wall, fortification or door on it, when finishing such sites would shut the hall. Letting a builder stay out for it was not taken: in `E-done` the siege is already on the map at the alarm, and it would mean a new exception in how work is given out under the Hearth alert. Barring a scaffold would be untrue, since dwarves walk through one all day.
- **The line gives the way out:** a door that stands open on the same way is named with it. In `E-done` that is the east door.
