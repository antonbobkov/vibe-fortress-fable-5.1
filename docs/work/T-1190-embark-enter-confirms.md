# T-1190 — Enter on the embark screen asks before embarking

**Source:** the owner's feedback of 2026-12-14 · **Size:** S · **Needs:** — · **Status:** open

## Why

The owner (2026-12-14): "embark screen press enter - ask sure to embark?". `Enter` embarks at once (after the no-pick, no-axe, no-food and no-drink questions), so a stray Enter while editing skills or supplies starts the game.

## What to do

`Enter` (and the Embark button) asks "Embark now?" with the party size, spent and budget in one line (a new confirmation `c_embark`, default Yes so a deliberate Enter-Enter is quick, Esc or No goes back with nothing lost), after the existing missing-tool and missing-food questions. Testing mode asks too. Strings in strings.json; spec `ui-screens/embark.md` § Validation; e2e flows that embark press Enter twice (update them).

## Spec

`04-implementation/ui-screens/embark.md` § Validation display.
