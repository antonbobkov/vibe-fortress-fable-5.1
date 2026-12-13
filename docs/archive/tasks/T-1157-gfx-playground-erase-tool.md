# T-1157 — Playground: an erase tool whose plain drag selects and erases, for mouse-only play

**Closed:** 2026-12-13, in 08f69174.

**Source:** [T-1145](T-1145-gfx-playground-select-to-erase.md) (its optional part; play-test 7 § 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1145 made erasing findable in graphics mode: the Playground's status row names "[Shift]+drag select · [Delete] erases", and a `Shift` press opens no panel over the drag. Erasing still needs a modifier and a key. A player with the mouse alone (24 § Input model: every action has a click) cannot erase in a playground in graphics mode, where a plain left drag pans.

## What to do

- In a playground, offer an erase tool: a key (one the fortress keymap leaves free: `x` is the build tool's material key and `e` the Mood panel's) and an entry on the status row that a click arms. Armed, a plain left drag draws a box and erases its tiles on the release, as `Delete` on a selection does (24 § Playground › Erasing); `Esc` and a right click disarm it.
- Fit the entry into the status row's give-way order (24 § Playground), keeping `[≡] more` at 80 columns.
- Record the tool in 24 § Playground and § Input model.

## Tests

Unit (graphics, playground): the tool armed by its click, a plain drag over a built workshop erases it and the dug tiles; the status row at 80 columns still ends with `[≡] more`.
