# T-833 — Deep powder P5: the burst rune and blasting oil

**Source:** [Deep Powder and Sealed Vaults design](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-829 · **Status:** open

## Why

Two more ways to blast, each from a different place with a different price (design § 2a).

## What to do

- The burst rune at the runeforge: a line blast 1×1×5 that stops one tile into wardstone, Deep pressure as one worked deepsilver bar, immune to fire and water, spoiled half the time under skill 3.
- Blasting oil from caravans only (from Year 3, about 1 caravan in 6, one cask): as two kegs, not spoiled by water, set off when its carrier is hit, falls or is knocked down; the trade screen's line; the caravan that arrives a wagon short.
- Arenas for both.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
