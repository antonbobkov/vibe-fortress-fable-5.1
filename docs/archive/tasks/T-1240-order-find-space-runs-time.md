# T-1240 — A space typed in Add order's Find runs time

**Closed:** 2026-12-15, in c840beb5e.

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

On summer day 23 the hall had no drink, so I paused, opened Orders, pressed `[n]` and typed "brew drink". The Find field read "brewdrink" and the fortress was running at 4×. The space was not typed: it went to the global pause key and resumed time. I tried again from a paused game with "brew " (`reports/audits/2026-12-15-playtest-14/order-find-space-runs.webp`: Find "brew", status row "4×", a fire alert arriving behind the panel). A second space pauses again, so the player only sees it if they look at the status row.

The Add order picker keeps its filter as "lower-case letters" (`src/ui/panels/orders.ts`, `picker.filter`), so a space is not part of the filter and falls through to the fortress keys. The keymap says otherwise: in a focused text field, letters, digits and `Space` are typing, and "the order picker" is named among those fields (`docs/03-content/ui-keymap-and-screens.md`, the reserved-keys table). Recipe and study names have spaces in them ("brew drink", "easy meal", "mechanic's workshop"), so players will type them. Pausing to order is what the game teaches (`hint_paused`), and this is the moment the space unpauses it.

## What to do

- In the Add order picker, take a space as part of the filter: match it as a word break, so "brew drink" finds Brew drink and "easy m" finds Easy meal. If that is not wanted, at least swallow it, so that it never reaches pause.
- Check the other type-ahead filters a panel opens with the cursor in a text field: the Stocks, Units and Log `/filter:` fields, the Build list's find, the embark's skill and supplies find, and the world filter. In each, `Space` must not pause or resume.

## Spec

`docs/03-content/ui-keymap-and-screens.md` § Orders (the Add order paragraph): say that letters, `Space` and `Backspace` edit the recipe filter, and that a space matches a word break. The reserved-keys row already covers the rest.

## Tests

- A UI test: pause, open Orders, press `[n]`, type "brew drink". The filter is "brew drink", Brew drink is highlighted, and the game is still paused.
- The same check for each `/filter:` field listed above.

## Decision

- A space in Add order's Find is typed: it matches a word break only, so "brew drink", "brew d", "ew dr" and "easy m" find their recipes; letters run together still match as before ("brewdrink"). Case, apostrophes and hyphens do not count ("mechanics w").
- A space is typed one at a time and never first (a second one, or one in an empty filter, is swallowed); either way it never reaches the pause key.
- The other `/` filters (Stocks, Jobs, Log, Units, Civilizations) already took a space as text; the test pins Stocks, Jobs, Log and Units. The embark's skill and supplies finds and the world filter run no time, and the Build list has no find field.
- Spec: `ui-keymap-and-screens.md` § Orders, the Add order paragraph.
