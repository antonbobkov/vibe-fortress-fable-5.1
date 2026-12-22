# T-1462 — Help draws the minus sign "−" as "?": "the selected order's count ?1 (Shift: ?10)"

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 9) · **Severity:** trivial (one help row reads wrong) · **Size:** S · **Status:** open

## Why

Help › Keys, page 5, Orders panel, glyph mode at 1920 × 1080 (picture `help-minus-as-question`):

```
+ =  the selected order's count
     +1 (Shift: +10)
- _  the selected order's count
     ?1 (Shift: ?10)
```

The row's text in `src/content/keymap.json` (from `docs/03-content/ui-keymap-and-screens.md`; `src/ui/keymap.ts` maps it) uses U+2212 MINUS SIGN: "the selected order's count −1 (Shift: −10)". The cell atlas has no glyph for it, and the compositor's `glyphOf` falls back to `?`. I found no other player-facing text with it: the U+2212s elsewhere in `src/` are comments and the `delta` notes of `reputationEvents.json` (check that those are never shown).

## What to do

- Use the ASCII hyphen-minus in that keymap row (`keymap.json` and its doc row), and add a `strings:check` rule (or a unit test over the keymap and `strings.ts`) that every player-facing character has a glyph in the atlas.
- Or add `−` to the atlas, drawn as `-`.

The first is smaller and catches the next one.

## Tests

- A unit test: every character in `keymap.json`'s rows and in `strings.ts` is in `glyphChars(registry)`.
