# T-1379 — "Carries no ammunition for the hunt" while the top bar says Ammo 32: the bolts lie where they fell

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 10) · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`), Year 1. The hunter shot deer across the forest; most "got away" to the map edge. Through winter the log said "Rannveig Brighthand carries no ammunition for the hunt." (and the same for Valdis Frostvein) again and again. The top bar said Ammo 32.

The 32 bolts were loose on the ground where they had fallen: at the map edge (0,56 and nearby) and across the forest. No haul job brought them back. Part of that was my doing: my only stockpile still had its new-stockpile preset, "Nothing", so the Stocks line read "161 goods wait: 146 no stockpile". But the hunter would not pick up a bolt either, and the alert never said where the bolts were. The count adds up every bolt the fortress owns, wherever it lies, so the bar says the fortress has ammunition while the hunter can't get any.

## What to do

- Either haul spent bolts back like any loose good (they need a stockpile that takes ammo, and the default presets may not; check), or let a hunter with an empty quiver pick up bolts within reach before abandoning the hunt.
- Make the alert say where they are: "Rannveig Brighthand carries no ammunition for the hunt: 32 bolts lie loose, none in a stockpile."
- Maybe the top bar's Ammo counts only stocked ammunition, as Food counts only food that can be eaten.

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` (§ Hunting, ammunition).
- `docs/02-systems/13-items-and-storage.md` (hauling loose goods).

## Tests

- A system test: a hunter whose bolts lie loose within reach collects them, or a haul job does, and the next hunt starts.
