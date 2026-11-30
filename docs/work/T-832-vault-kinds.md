# T-832 — Deep powder P4: the tomb, the drowned vault and the Hollow vault

**Source:** [Deep Powder and Sealed Vaults design](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-831 · **Status:** open

## Why

The other three vault kinds and their surprises (design § 5).

## What to do

- The king's tomb with its relic and its guardian (`blind_stalker`, or a new `vault_warden` at cavern three's depth); the drowned vault full of water; the Hollow vault with its pressure and emergence, and its carving's warning.
- Weights 4 / 3 / 2 / 1. T-802's six-year probe at peril 2 opens a vault to measure what it brings.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## From T-831

- Stage 10a already draws each vault's kind from these weights (`VAULT_KINDS` in `terrain/generate/vaults.ts`); a kind not in `VAULT_KINDS_BUILT` reads as a treasure vault, so adding one there changes no vault's place or size. Its contents are drawn after the place, on `terrain.vaults`, and laid when it opens (`openVault` in `terrain/api.ts`): a kind's contents, its guardian, its water and its pressure belong there.
- Its strings are keyed by kind: `announce.vault_read.<kind>`, `announce.vault_opened.<kind>`, `ui.threats.vault_kind.<kind>`. 18 adds renown only for `treasure` (`RENOWN_TREASURE_VAULT`).
