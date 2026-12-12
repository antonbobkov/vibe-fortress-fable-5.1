# T-1142 — The T-672 abandon test fails now and then on a loaded runner

**Closed:** 2026-12-12, in HEAD.

**Source:** CI of branch `t-dig-anim-sleep-slide`, 2026-12-12 (run 49001758155, unit shard 2), and master's gate run 48994517225 the same day · **Size:** S · **Needs:** — · **Status:** open

## Why

`test/unit/ui/t672-sticky-preset.test.ts` › "asks first, records the legend, and returns to the world map on the abandoned site" presses `y` on the abandon confirmation and waits with `vi.waitFor`'s default 1 s for the world map. The abandon awaits the final save (`settled()`) and the re-embark before the screen changes. Alone it takes about 0.1 s after the key; on a busy runner or a loaded machine it sometimes takes over 1 s, and the test fails with the screen still `game_menu`. It failed this way on master's gate and on an unrelated branch the same day, and passed on a rerun.

## What to do

- Give that `waitFor` a timeout that fits the save and the re-embark (as other UI tests that wait on a save do), or wait on the game's own `settled()` before asserting the screen.
- Check the other `vi.waitFor` calls in `test/unit/ui/` that wait on a save or a world load for the same default.

## Decision

The abandon and retire waits for `world_map` and `legend` now allow 30 s, the same order as the test's 120 s limit. No other test in `test/unit/ui/` waits on a screen change after a save with the default 1 s.
