# T-1177 — Military's "order one [o]" names a key that, in Military, turns the squad off

**Closed:** 2026-12-13, in b09d6cd5.

**Source:** [T-1170](T-1170-caption-keys-clickable.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

Under a squad's armed line, Military says `No spear in stock: order one at a forge [o] or buy one.` (`panels.md` § Military). The `[o]` there means the Orders panel's letter, but Military binds `o` itself: `[o] Off [t] Train [v] Active` (`ui.military.mode_keys`), and a panel's own letters come before the panel letters (D-253). A player who reads the line and presses `o` with Military open turns the squad's mode to off and does not reach Orders. T-1170 made the `[o]` a button that opens Orders, so the click is right; the key the caption names is not.

## What to do

Make the line name a way to Orders that works from Military: `Esc` then `[o]` (as `panels.md` says any panel is reached), or a key Military does not bind, or drop the key and keep the click. Decide in the work, put the rule in `panels.md` § Military, and change `ui.military.no_weapon_stock` and `ui.military.no_weapon_stock_any`.

## Tests

A unit test: with Military open and the stock line showing, the key the line names reaches Orders and leaves the squad's mode as it was.

## Progress

Done on branch `t-ui-help`. The line names `([Esc] then [o])`: `Esc` backs out of Military and `o` then opens Orders, the way `panels.md` says any panel is reached; Military binds nearly every free letter, so no single key fits, and dropping the key would leave the keyboard player with nothing. A click on either cap opens Orders, as T-1170 made the `[o]`. Rule in `panels.md` § Military; test `test/unit/ui/graphical/t1177-military-stock-key.test.ts`.
