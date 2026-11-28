# T-830 — Deep powder P2: hazards and second uses

**Source:** [Deep Powder and Sealed Vaults design](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-829 · **Status:** open

## Why

The same drawbacks as the Gloam's kegs, and reasons to make nitre and brimstone without blasting (design § 2b, § 4).

## What to do

- Wet powder, fire and heat, chains of kegs up to the cap, powder off by default in stockpiles, the stockpile panel's warning and the hint.
- Nitre as fertiliser (counts twice) and as a meat cure at the kitchen; brimstone salve (infection); fire arrows and bolts at the bowyer; brimstone as a fire stone at the runeforge (about two thirds of garnet's power).
- Arenas: a keg by fire and by magma; chains of 1, 3 and 10 kegs; salve against infection. A paired sweep if the script's food or medicine is touched.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
