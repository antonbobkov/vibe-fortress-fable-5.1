# T-1132 — Help and the Jobs panel still show keys as raw "[d]" in graphics mode

**Closed:** 2026-12-12, in da1128e6.

**Source:** [graphics play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) § 4 · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1085 turned the `[k]` keys in hints, log lines and tooltips into key caps in graphics mode. Three places were missed:

- **Help › Start:** the rows show `[d]`, `[z]`, `[b]`, `[o]`, `[e]`, `[m]` and `[?]` as yellow text in brackets (`p-help.png`).
- **Help › Keys:** the keys are plain lantern letters beside their actions, not caps (`p-help-keys.png`). This is the one page that is about keys, and it shows them least like keys.
- **Jobs:** the rule over the waiting orders reads `Orders waiting (1) [Tab]` (`t06-jobs.png`; the string `ui.jobs.orders_waiting`), drawn through `separator`, which doesn't mark caps.

## What to do

- Draw Help › Start's rows through `label` with `caps`, or mark their key spans (`markKeyCaps`), as the hints are.
- Draw Help › Keys' key column as caps: one cap per key, with chords such as `Ctrl+↑` as a cap per part.
- Let `separator` mark a `[k]` in its title as a cap (the cap sits on the rule), or move `[Tab]` out of the title into a row of its own.
- Glyph mode stays as it is.

## Tests

Unit (graphics): Help › Start, Help › Keys and the Jobs rule each give a `keycap` mark for every key they name, and no `[` cell next to a key letter.
