# T-847 — The Sunken Halls' sleeping blind stalker is never spawned

**Source:** [T-832](../archive/tasks/T-832-vault-kinds.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

`sunken_halls` (03 § stage 10, `regionTraits.json`) lays its vault's deepsilver axe, helm and breastplate and "one sleeping `blind_stalker`" as entries of the map's spawn list (`LocalMapResult.spawns`, `kind: 'creature'`, `asleep: true`, `terrain/generate/traits.ts`). The arrival spawns only the list's items (`spawnTraitItems` in `src/systems/embark/arrival.ts`: "creatures belong to 08 and 18"), and neither 08 nor 18 reads the creature entries: 18 spawns `wyrm_roost`'s wyrm from the trait itself, in its initial cavern spawns, and nothing spawns the halls' stalker. T-832 met it while building the king's tomb's guardian, which 18 spawns when the tomb opens (`spawnVaultGuardian` in `threats/caverns.ts`).

## What to do

- Have 18 spawn the spawn list's creature entries at embark, asleep where `asleep` says, as cavern monsters woken by 18's proximity wake (`checkProximityWake`), or give the halls' vault a guardian through `spawnVaultGuardian` when its plain-rock seal is dug.
- A sunken-halls map would then hold one more creature from day one, taking an entity id: no sweep seed has the trait, but check with a paired sweep and the instrument.
- A unit test: a sunken-halls map's stalker is on its vault's floor, asleep, and wakes when a dwarf comes within 12.
