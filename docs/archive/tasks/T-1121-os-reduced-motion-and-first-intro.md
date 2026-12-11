# T-1121 — Follow the system's reduced-motion setting, from the first launch

**Closed:** 2026-12-10, in 6ebc16b3.

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** S · **Needs:** — · **Status:** open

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

## Decisions

- The default of Reduced motion is the system's `prefers-reduced-motion: reduce`, read once at start (`prefersReducedMotion`, the app's `matchMedia`; off where there is none). It holds until settings are stored; a stored choice wins, and Reset to defaults gives the system's back (24 § Accessibility and comfort, `ui-keymap-and-screens.md` § Settings table).
- With it on the intro does not move: its title with its caption and skip line shows still for `INTRO_STILL_MS` (4000 ms, *unmeasured*), then the main menu opens. The deep intro's last frame is faded to black, so its still is the title scene just before its `fade_out` (the film's `still` moment); the hall intro's is its last frame; any key or click still skips it (`menus-and-world.md` § Intro). The intro follows the setting alone, not the test build's forced drawing, so `?intro=on` keeps playing the film in the e2e specs.
- An alert's second with it on: no band. An alert line already starts with its steady `!` in `alert` (danger `!!`), so no second mark is added: a `!` before it would read as a danger line's `!!`. In graphics mode the line's card icon and the feed card mark it (24 § Announcements and the log).
- The start-up edit is small and separate from the display-mode default (`d257-graphics-default`): a few lines in the `Game` constructor and one in `resetSettings`; `loadSettings` and `boot` are untouched.
