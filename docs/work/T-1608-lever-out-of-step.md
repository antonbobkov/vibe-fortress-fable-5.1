# T-1608 — A lever pulled before its link is done is out of step with its bridge

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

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
