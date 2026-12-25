# T-1608 — A lever pulled before its link is done is out of step with its bridge

**Closed:** 2026-12-25.

**Source:** [play-test 40](../../../reports/audits/2026-12-24-playtest-40.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

With a siege a day off I built a drawbridge and a lever, ordered the link, and pulled the lever at once. The game said "A dwarf will pull Lever #1, but it is linked to nothing yet." The link was then finished and the bridge stayed down. With the ram at the door I pulled again. A dwarf walked to the lever and pulled it, **nothing moved, and nothing was said**. The third pull raised the bridge, hours later.

## Why

The first pull turned the lever on with nothing linked. The new link does not bring the bridge to the lever's state. The second pull turned the lever off, and `applyMechanism` (`systems/buildings/build.ts`) returns at once for a bridge that is already down.

## How to reproduce

Load `02-ram` in `out/t-playtest-40-saves/` and pull Lever #1 at (70,46,z32).

## What to do

Either of these, the first for choice:

- A pull turns over what is linked: with one bridge linked, every pull moves it.
- Or a finished link sets the lever to its target's state.

In both, a pull that moves nothing says so: "Lever #1 was pulled. Nothing moved."

## Done when

A test pulls a lever, links it to a bridge, pulls once more, and the bridge moves.

## Decision

The first way. A pull goes by what is linked and not by the lever ([14](../../02-systems/14-buildings-and-rooms.md) § Mechanisms, *A pull*):

- With one target, every pull moves it.
- Several out of step (a raised bridge and an open door, a second bridge linked later): the first pull raises every bridge, locks every door and opens every floodgate that is not so yet, and leaves the others; from the next pull they turn over together. The shut gate is chosen because a lever is pulled in a hurry when something is at it.
- A door the alert has locked counts as locked, so a pull opens it.
- A caged creature is let out by a pull that sends `on`, as before. A lever linked to cages alone lets out what they hold at every pull; one that also works a bridge goes by the bridge.
- A second pull while the first is on its way (`LINK_DELAY_TICKS`) turns it back.
- A pull that moves nothing (no link, an empty cage, a spent blast trap) is told in the log: "Lever #1 was pulled. Nothing moved: it is linked to nothing."

`02-ram` was saved after the silent pull, with the lever off and the bridge down, so its next pull raises the bridge with the old code too. With its lever set on, as it stood one pull earlier, the old code turns the lever off and leaves the bridge down for the two days watched, and the new code raises it at that pull.
