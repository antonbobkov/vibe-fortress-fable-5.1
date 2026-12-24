# T-1544 — The bearers' list names what the artifact replaces, not whether it is better

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 3) · **Severity:** minor · **Size:** S–M · **Needs:** nothing · **Status:** open

## What was seen

Flintbrow is a tin breastplate with +5 armor. "Who shall bear Flintbrow?" lists the soldiers first, with what each puts down at the right end of the row: "bronze brea»", "deepsilver »", "nothing". So the list does say what is replaced, though the panel cuts most of the names. It does not say whether the artifact is better. Is a tin breastplate with +5 armor more than a deepsilver one? A player has to look both up, and one who reads "artifact" gives it to the best fighter, who may be worse off for it. Nor does the list say who is good with the thing: for Hollowhall, an iron crossbow, no row tells who shoots well.

This is where an artifact is a line in a list and not a choice.

## What to do

Proposal: the row's right end gives the change in the number that matters, as the rules reckon it, in the good or the bad colour ("+3 armor", "-4 armor"), and the chosen row's whole text stands under the list: what is put down, both numbers, and for a weapon the bearer's skill with it. "nothing" stays as it is.

## Spec

`ui-screens/fortress-screen.md` (the artifact's page and its bearers); 13 § Artifacts.

## Tests

A row for a bearer with a better piece shows the loss in the bad colour; one with nothing worn shows the gain; a weapon's chosen row names the skill.
