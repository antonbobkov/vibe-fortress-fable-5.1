# T-1021 — Graphics: key caps for long key names

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-964's work file](T-964-gui-menus-dialogs.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`label` reads a `[k]` as a key only when at most six characters stand between its brackets, so a key named `[Shift+F1]`, `[Ctrl+→]` or `[PageDown]` is not coloured as a key in glyph mode nor drawn as a key cap in graphics mode (the tutorial's box: `[F1] skip step` has a cap, `[Shift+F1] end tutorial` does not).

## What to do

- Decide the longest key name a caption may carry (the keymap's longest label) and let `label` and `writtenKeycap` take it, so every key a caption names is a key. This moves glyph goldens where such a key is drawn (its colour): name them in the commit.

## Tests

Unit: `[Shift+F1] end` colours `Shift+F1` as a key and records a key cap over `[Shift+F1]`.

## Decisions (made while building it)

- **The longest key name** a caption may carry is what the keymap can write: `Ctrl+` and `Shift+` before a named key or one character, up to `Ctrl+Shift+Backspace` (20). A fixed length would either miss a rebound name or read any long word in brackets as a key (`[Graphics]`, the stockpile's `[{classes}]`). So `isKeyText` (`widgets/label.ts`) keeps the old rule, any text of at most six characters, and adds a longer text only when it is a key name in that form (`F1`–`F12`, `Esc`, `Enter`, `Space`, `Tab`, `Backspace`, `Delete`, `Insert`, `Home`, `End`, `PageUp`, `PageDown`, or one character). `label` and `writtenKeycap` both use it.
- **No glyph golden moved:** no caption in a render golden names a key longer than six characters in brackets (the Keybindings editor's `Shift+F1` is a column, not a caption). The tutorial box's `[Shift+F1] end tutorial` is now coloured and capped in both modes.
- Not changed: `Keymap.relabel` renames a caption's written key of at most eight characters (`[^\]\s]{1,8}`), which covers every key a caption is written with today (the longest is `Shift+F1`); a caption written with `[Shift+Tab]` or `[Backspace]` would not be renamed when rebound. Nothing writes one, so it is left as it is.
- Spec: 24 › Marks (the Button bullet).

## Tests

`t983-gui-interaction.test.ts` (T-1021): `[Shift+F1] end` colours `Shift+F1` as a key and records a key cap over `[Shift+F1]`; `writtenKeycap` does the same; every key name the keymap writes is a key and `[Graphics]` is not.
