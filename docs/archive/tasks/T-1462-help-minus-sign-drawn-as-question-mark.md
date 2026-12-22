# T-1462 — Help draws the minus sign "−" as "?": "the selected order's count ?1 (Shift: ?10)"

**Closed:** 2026-12-22, in 79e8021d4.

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

## Decision

(Agent, owner away, 2026-12-22.) The first option: the Orders row is written with the ASCII hyphen-minus ("the selected order's count -1 (Shift: -10)") in `ui-keymap-and-screens.md`, `src/content/keymap.json` (exported) and `keymap.ts`'s action map. A unit test checks that every character of the keymap's rows (keys and actions) and of both strings tables (`UI_STRINGS` and `strings.json`) has a glyph through the surface's glyph map, aliases included (`GLYPH_ALIASES` already draws `×`, `–`, `—`, `…`, `▸`, `▾` as their nearest glyphs); U+2212 was the only one without. The `delta` notes of `reputationEvents.json` are never shown (Civilizations prints the number, `reputationFigure`).

Test: `test/unit/ui/t1462-text-has-glyphs.test.ts`.

## Progress

Done on branch t-ui-minor (2026-12-22): code, spec, strings and test. Local gates green (lint, typecheck, content, strings, interface, docs; vitest test/unit/render, test/unit/ui, test/golden: 3414 passed). No CI of its own (light-testing week; the merge gate runs CI).
