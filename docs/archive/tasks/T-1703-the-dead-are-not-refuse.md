# T-1703 — "corpse of Runa Marblecloak · Refuse · 2 ☼"

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 9 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

"Runa Marblecloak has not left, unburied at (43,51,z27). A coffin gives rest; Look says what else would." I went to look, at two in the afternoon. The card said: Refuse. 2 ☼. Material: skull. Owner: no one. Flags: none.

The ghost's own card says what she wants, but it is there only from sunset to sunrise. By day the body is all that Look can find, and it knows nothing. ([picture](../../../reports/audits/2026-12-25-playtest-48/5-refuse-two-coins.webp))

## How to reproduce

`b9-ghost-au18` in `out/t-playtest-48-saves/`: `[k]` on (43, 51, z27).

## What to do

A dead dwarf of the hall has a card of its own:
- her name, title and trade, how she died, and by whom;
- "Waits for a coffin", with the key, or who is carrying her;
- if she lingers, what she wants, and "She walks from sunset to sunrise."

No value, no material, no "Refuse".

## Done when

The save's card reads so, and the alert's "Look says what else would" is true by day.
