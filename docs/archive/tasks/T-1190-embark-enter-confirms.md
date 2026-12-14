# T-1190 — Enter on the embark screen asks before embarking

**Closed:** 2026-12-13, in 86bc10f4.

**Source:** the owner's feedback of 2026-12-14 · **Size:** S · **Needs:** — · **Status:** open

## Why

The owner (2026-12-14): "embark screen press enter - ask sure to embark?". `Enter` embarks at once (after the no-pick, no-axe, no-food and no-drink questions), so a stray Enter while editing skills or supplies starts the game.

## What to do

`Enter` (and the Embark button) asks "Embark now?" with the party size, spent and budget in one line (a new confirmation `c_embark`, default Yes so a deliberate Enter-Enter is quick, Esc or No goes back with nothing lost), after the existing missing-tool and missing-food questions. Testing mode asks too. Strings in strings.json; spec `ui-screens/embark.md` § Validation; e2e flows that embark press Enter twice (update them).

## Spec

`04-implementation/ui-screens/embark.md` § Validation display.

## Progress

- Built: Enter or the Embark button asks "Embark now? 7 dwarves, spent 1,486 of 1,700 ☼." (`c_embark`, default Yes), after the missing pick and missing food or drink questions; testing mode asks with "spent N ☼ in testing mode". Content row in `ui-keymap-and-screens.md` § Confirmations, strings in `strings.ts`. Spec: `ui-screens/embark.md` § Validation, `02-embark-and-loadout.md`, `24-ui-and-input.md` § Confirmations.
- Tests: the unit tests that embark answer the question; every e2e flow that embarks from the screen goes through `embarkNow` (`test/e2e/helpers.ts`); `generate-and-embark` checks the text, that Esc goes back with nothing lost, then embarks. Pictures: `out/t-owner-ui-shots/after-confirm-*.png`.
- Gates: lint, typecheck, docs, strings, interface and content checks clean; CI run 49235654179 green, e2e 59 passed. Done.
