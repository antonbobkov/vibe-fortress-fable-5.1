# T-1835 A night that did not end

**Closed:** 2026-12-27.

**Source:** the orchestrator's look at T-1832 in a real window, 2026-12-27: at 4x, about 9 frames a second, a whole clear day stayed at the night's brightness, also while paused.

The graphical map begins to pass to a new light only once the view is built in it. Two things could keep it from ever being built: the levels built ahead and the new light's layers let go of each other's half-built layer, and the new light was skipped in every frame that built any other layer.

## Done when

A light never waits longer than a set time, whatever is not ready, at 60 and at 9 frames a second.

## Decision

No level is built ahead while a light waits; the light has a share of every frame; after `ISO_LIGHT_WAIT_MS` it is shown whatever is not ready (`docs/02-systems/23-rendering.md` § Performance). On a slow machine the first dusk and dawn after a load can begin up to 3 s late.
