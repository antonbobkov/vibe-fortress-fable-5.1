# T-881 — A conscious patient rests where it stands through critical hunger and thirst, under "Resting in hospital" with no hospital

**Source:** the 2026-12-03 email screenshots (orchestrator), staging T-871's give-up scene on master `38e14113` · **Size:** S · **Needs:** — · **Status:** open

## Why

10 § Behavior selection puts `patient` (step 3) before needs (step 4): a conscious patient goes to its bed, or rests where it stands with no bed, and "care jobs feed them" (17's `feed_patient` and `water_patient`). The brain (`src/systems/dwarves/brain.ts`, the `isPatient` branch before the needs loop) does so even at a critical need. In the screenshot helper's scene, a wounded civilian with no hospital, whose hunger and thirst the helper had set to 99 with food and ale 6 tiles away, stayed "Resting in hospital" at hunger and thirst 100 for 250 ticks. Its own setup raised the needs, so this is a lead: it is not known whether 17 offers feed and water jobs to a patient with no hospital, or whether anyone takes them in time.

Its activity also reads "Resting in hospital" where there is no hospital, or no bed.

## What to do

- Find whether a conscious patient that nobody feeds can starve or die of thirst (no hospital, no medic, a party of one). If it can, decide: a conscious patient serves a critical hunger or thirst itself and returns to rest, or 17 makes sure it is fed. Record the decision in 10 step 3 and 17.
- The activity text names where it rests: "Resting in hospital" only in a hospital bed; otherwise e.g. "Resting where it lies" (strings, § Player-facing behavior).
- Unit test of a lone patient with critical hunger and food in reach. Paired sweep, defence and instrument if the brain changes.
