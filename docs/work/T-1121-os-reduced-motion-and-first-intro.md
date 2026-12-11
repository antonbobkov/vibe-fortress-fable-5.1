# T-1121 — Follow the system's reduced-motion setting, from the first launch

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

Settings › Reduced motion works: in graphics mode with it on, a paused fortress is still to the pixel, and the fluids and weather stop. But a player has to find it first:

- The game never reads the system's own setting (`prefers-reduced-motion`; nothing in `src/` calls `matchMedia`). A player who has turned motion off for every app gets it on here.
- The first launch plays the animated intro before the player can reach Settings.
- The log strip's alert flash plays with Reduced motion on (one second of a lit band behind a new alert line).

## What to do

- With no stored settings, take `reducedMotion` from `matchMedia('(prefers-reduced-motion: reduce)')` (24 § Settings: the default of the setting); a stored setting wins after that.
- With Reduced motion on, the intro shows its last frame (the title, still) and the log's flash is a steady mark (`!` in `alert`, no band).
- Write both in 24 § Accessibility and comfort.

## Tests

Unit: `loadSettings` with an empty store and a `matchMedia` stub answering `reduce` gives `reducedMotion: true`. Unit: with Reduced motion on, two frames of the intro at different times are the same picture, and an alert's log line draws the same at 0 and 500 ms.
