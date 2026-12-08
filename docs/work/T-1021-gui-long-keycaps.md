# T-1021 — Graphics: key caps for long key names

**Source:** [T-964's work file](../archive/tasks/T-964-gui-menus-dialogs.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`label` reads a `[k]` as a key only when at most six characters stand between its brackets, so a key named `[Shift+F1]`, `[Ctrl+→]` or `[PageDown]` is not coloured as a key in glyph mode nor drawn as a key cap in graphics mode (the tutorial's box: `[F1] skip step` has a cap, `[Shift+F1] end tutorial` does not).

## What to do

- Decide the longest key name a caption may carry (the keymap's longest label) and let `label` and `writtenKeycap` take it, so every key a caption names is a key. This moves glyph goldens where such a key is drawn (its colour): name them in the commit.

## Tests

Unit: `[Shift+F1] end` colours `Shift+F1` as a key and records a key cap over `[Shift+F1]`.
