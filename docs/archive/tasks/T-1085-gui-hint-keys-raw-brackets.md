# T-1085 — Hints, log lines and tooltips show keys as raw "[d]" brackets

**Closed:** 2026-12-10, in e3eeece1.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

Labels draw their `[k]` keys as key caps in graphics mode, but text drawn through `surface.text` or labels with `keys: false` do not: the first-minutes hints ("Press [d] to dig"), some log lines and the tooltips show keys as yellow-less raw brackets, so the same key looks one way on a button and another in the sentence that tells the player to press it.

- Screenshot: `out/golden/iso/gui-build.png (the hint line: "Designate a place to dig with [d]")`, `out/gui/shots/1280x800/ph-menu-03-log.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, start a new game with hints on (the default) and read the hint at the map's top; open the log (`a`).

## What to do

- Draw the hints', tooltips' and log lines' `[k]` keys as caps in graphics mode (through `label`, or by marking their key spans), keeping their colours and their words in glyph mode.

## Tests

Unit: in graphics mode a hint naming `[d]` records a `keycap` mark over it; glyph mode cells unchanged.

## Decisions

- A `[k]` drawn whole in a log line or a hint (the strip, the Log panel, the feed's cards) and in a tooltip box is a `keycap` mark in graphics mode (`label`'s `caps` option, `markKeyCaps`); the cells keep their colours, so glyph mode is unchanged, and the cap draws the key in lantern as every cap does. A key cut by the width is not a cap.
- Spec: 24 › The status bar, the log and notifications; `graphical-mode.md` § `UiMark`.
