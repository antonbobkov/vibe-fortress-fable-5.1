# T-1123 — Graphics the default display for new players

**Closed:** 2026-12-10, in d0f015d9.

**Source:** the owner's decision of 2026-12-10 on D-257 ([decisions.md](../../decisions.md)), after the four graphics play-tests ([1](../../../reports/audits/2026-12-10-graphics-playtest.md), [2](../../../reports/audits/2026-12-10-graphics-playtest-2.md), [3](../../../reports/audits/2026-12-10-graphics-playtest-3.md), [4](../../../reports/audits/2026-12-10-graphics-playtest-4.md)), which all recommend it · **Size:** S · **Needs:** none · **Status:** open

## Why

Glyphs stayed the default display until the parity audit; the owner has now chosen graphics.

## Decisions

- `DEFAULT_USER_SETTINGS.display` is `graphics`. A player with nothing stored, or a stored row without a display, starts in graphics mode; a stored display, either mode, is kept. `Reset to defaults` sets graphics, as it sets every other preference to its default.
- The game draws glyphs until its settings are loaded (`Game.loadSettings`); the launch waits for graphics mode's code before its first frame, so the first screen is never glyphs first. The page is black (the body's colour) while the code loads.
- A switch to graphics builds the sprite atlas at once; if the code does not load or the atlas cannot be built, the game draws glyphs, the setting reads glyphs for the session and is not saved (the next launch tries again), and the log says so only once a fortress runs.
- A test build still starts in glyph mode whatever is stored; `?display=settings` starts it as a release build does, for the e2e of this task.

## Spec

23 § Graphical mode › The mode; `ui-keymap-and-screens.md` § Settings; `menus-and-world.md` § Settings; graphical-mode.md (opening, § Loading); testing-strategy.md § E2E harness; the README.

## Tests

`test/unit/ui/d257-graphics-default.test.ts` (fresh profile, stored glyphs and graphics, a test build's start mode, a failed atlas); `test/e2e/graphics-default.spec.ts` (`?display=settings`: fresh profile, stored choice across reloads, the graphics code refused). Tests that drew the settings screen or loaded settings on a fresh store as glyph mode now choose glyphs explicitly.

## Closed (2026-12-10, branch d257-graphics-default)

Done as decided above. CI run 48707257728 green (e2e: 57 passed; unit shard 2 passed on its rerun after an unrelated fast-check counterexample in `spatial.test.ts`, filed as `T-1124-spatial-kind-query-counterexample.md`). Screenshots of a new player's first screens: `out/d257-graphics-default-shots/` (the intro, the main menu in graphics, the main menu in glyphs with the graphics code refused).
