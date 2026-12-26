# T-1689 — Bandits are too weak for a ransom ever to be asked

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 6 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Bandit camps are the best raids by far for goods: 320 ☼ in three days, with nobody scratched. They are also no danger. Six recruits without armour had 48 of 48 against Kettlehythe.

So the ransom, one of the best scenes of the whole thing, never comes up in honest play. To see it I had to send two and three unarmed civilians on purpose, past "In 45 of 48 tries nobody came home. Send them?" Even then a second raid is safer than paying: Kettlehythe is one day away. Only in winter, with the passes closed, is the price the only way.

## How to reproduce

`g-wi28` and `f-au19` in `out/t-playtest-46-saves/` (the odds); `r-price`, `k-price` (a price asked).

## What to do

Own pick, to be tried by a probe on GitHub before it is settled:

1. Bandits from Year 3 on get a leader in iron and two or three bows, and a base count of 6 instead of 4.
2. Aim: six green dwarves in leather win about two of three, and one in five of these raids has somebody taken.
3. Nearer camps are weaker than far ones, so that the first raid stays kind.

Measure the caves again in the same run: the table in 27 § Balance is from before a dwarf could carry 10.

## Done when

The table in [27](../../02-systems/27-sorties.md) has the new odds for bandits and caves, and a green squad's try shows some red.
