# T-1245 — After one `Esc` too many, `Space` does nothing in the game menu

**Closed:** 2026-12-15, in c840beb5e.

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 6; also noted in play-test 13) · **Size:** S · **Needs:** — · **Status:** open

## Why

Closing a nested panel takes one or two `Esc`: Add order, then Orders; Build › Workshops, then Build; a zone tool. Pressing one too many opens the game menu (`reports/audits/2026-12-15-playtest-14/esc-menu-again.webp`). That is by design, and the keymap already softens it: a fortress panel's letter pressed in the menu closes the menu and opens the panel (`docs/03-content/ui-keymap-and-screens.md` § Game menu).

The commonest key after closing a panel, though, is `Space` to run the fortress, and in the game menu it does nothing. It happened to me four times in play-test 14, and three times in play-test 13. Each time I pressed `Space`, waited, and only then found the menu, while the fortress stood still. A player at 4× who closes Orders and presses `Space` gets a paused game behind a dimmed menu.

## What to do

- In the game menu, let `Space` (the pause key, however bound) close the menu and then pause or resume, as it would on the fortress screen. This is the same rule the panel letters follow.
- Since the menu pauses the game while open, define the result plainly: `Space` closes the menu and leaves the fortress running if it was paused when the menu opened. Or, simpler, it always runs.
- `+` and `-` (speed) could follow the same rule.

## Spec

`docs/03-content/ui-keymap-and-screens.md` § Game menu: add `Space` (and the speed keys, if taken) to the keys that close the menu and act as on the fortress screen.

## Tests

A UI test: the fortress paused, `Esc` with nothing open opens the game menu, then `Space`. The menu is closed and the game runs.

## Decision

- The pause key and the speed keys (`Space`, `+`, `-`, however bound) work in the game menu the way a panel letter does. They close the menu, restore the speed it paused, and act as on the fortress screen. So `Space` runs a fortress that was paused when the menu opened, and pauses one that was running. That is what the player meant either way, and it is the panel letters' rule.
- Not "always runs": a player at 4× who presses `Space` means to pause.
- Spec: `ui-keymap-and-screens.md` § Game menu.
