# T-1510 — Look says a bloodless dead's wound is bleeding

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 8) · **Severity:** minor — the panel says something that cannot be · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Thunderrest, Autumn 2: the Look of Borin the revenant, struck by Egil, gives his leg a "serious cut (bleeding)", in the alert colour, beside Blood 100%. He is `bloodless` and cannot bleed (17 § Bloodless), so a player reads that he will bleed out if left. `src/ui/panels/look.ts` (about line 1015) tests the wound's `bleed`, which every cut gets from its table, and not the species. By the same test the drowned, the risen, the barrow wight and constructs should read the same; only the revenant was seen.

## What to do

Do not flag a wound as bleeding in Look on a `bloodless` creature, or make its wounds with no `bleed` if nothing else reads it.

## Spec

- `docs/02-systems/17-health-and-medicine.md`, **Bloodless**.

## Tests

- Look at a cut revenant: no "bleeding". At a cut dwarf: as today.
