# T-847 — The Sunken Halls' sleeping blind stalker is never spawned

**Closed:** 2026-11-30, in 5026b6a3.

**Source:** [T-832](T-832-vault-kinds.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

`sunken_halls` (03 § stage 10, `regionTraits.json`) lays its vault's deepsilver axe, helm and breastplate and "one sleeping `blind_stalker`" as entries of the map's spawn list (`LocalMapResult.spawns`, `kind: 'creature'`, `asleep: true`, `terrain/generate/traits.ts`). The arrival spawns only the list's items (`spawnTraitItems` in `src/systems/embark/arrival.ts`: "creatures belong to 08 and 18"), and neither 08 nor 18 reads the creature entries: 18 spawns `wyrm_roost`'s wyrm from the trait itself, in its initial cavern spawns, and nothing spawns the halls' stalker. T-832 met it while building the king's tomb's guardian, which 18 spawns when the tomb opens (`spawnVaultGuardian` in `threats/caverns.ts`).

## What to do

- Have 18 spawn the spawn list's creature entries at embark, asleep where `asleep` says, as cavern monsters woken by 18's proximity wake (`checkProximityWake`), or give the halls' vault a guardian through `spawnVaultGuardian` when its plain-rock seal is dug.
- A sunken-halls map would then hold one more creature from day one, taking an entity id: no sweep seed has the trait, but check with a paired sweep and the instrument.
- A unit test: a sunken-halls map's stalker is on its vault's floor, asleep, and wakes when a dwarf comes within 12.

## Decisions made in the work

- **The first option: 18 lays the spawn list's creature entries at generation, asleep, and the proximity wake wakes them.** 03, the trait's content row and 02 already said the halls' vault holds "a sleeping `blind_stalker`" and that 18 takes the list's creatures; this makes the code do that, with no new event and no new saved state (`Hostile.home` and `behaviorState` are saved already). The second option, a guardian through `spawnVaultGuardian` when the seal is dug, would have needed the halls' vault recorded and saved and a hook on plain rock being dug, which no system has, for no difference the player sees: the stalker lies within three tiles of its seal, so whoever digs it is within 12 and wakes it. T-832 laid the tomb's guardian at opening to keep shut vaults off every map's entity ids; that reason does not reach the halls, whose trait no sweep or instrument map carries (Measurements).
- **Generic, by the tile: a creature entry in a cavern band is a monster of that cavern; one elsewhere is a guardian of no cavern whose home is its tile.** The halls' vault lies four levels under the highest ground of the far half (never below z 23, above cavern one's band), so its stalker is a guardian like a king's tomb's: no cavern counts, wakes or respawns it, and once awake it keeps to its vault and takes a dwarf within `VAULT_GUARDIAN_REACH` that can walk to it. A cavern monster's rules would have sent it up the halls' stair into the fortress once its seal was dug. Its stealth is the species' (a blind stalker's, as in the caverns).
- **The roost's wyrm comes from the spawn list too, in its roost.** Reading every creature entry would have laid `wyrm_roost`'s wyrm twice, and the existing wyrm was one at a random tile of cavern three, not in its roost beside its vein, which 03 never said. `spawnInitialCavernMonsters` no longer draws it; the list's entry, at the roost's floor (cavern three's band), is cavern three's one wyrm. A `wyrm_roost` map draws one number fewer on 18's stream at generation; no sweep or instrument map has the trait.
- **The proximity wake is now spec text, its 12 a constant (`MONSTER_WAKE_RADIUS`).** `checkProximityWake` wakes any sleeping cavern monster when a dwarf comes within 12 (Chebyshev, any level, through rock), with no line; 18 never said so. Written as the code does it; whether a cavern's sleepers should wake that way unannounced is [T-849](../../work/T-849-proximity-wake.md).
- **A guardian woken by a blast makes no line.** `wakeNearBlast` emitted `MonsterSpawned` with the monster's cavern, which for a guardian of no cavern read "has appeared in cavern 0".

## Measurements

- **No sweep or instrument timeline can move.** The twenty sweep seeds build their region with `traits: peril === 0 ? ['serene_vale'] : []` (`threeYearsWorld`), the instrument's twelve with `traits: []` (`playWildlifeYear`), and `regionSpec` keeps the traits it is given. Creature entries come only from `sunken_halls` and `wyrm_roost` (`terrain/generate/traits.ts`; ruins add items, the crater only moves tiles), and the removed wyrm draw ran only with `wyrm_roost`. A throwaway listing generated every sweep seed's map (48 × 48, as the sweep) and every instrument case's: all 32 have 0 creature entries (traits `["serene_vale"]` at peril 0, `[]` otherwise). So the change spawns nothing and draws nothing on them, and no paired sweep or instrument was run.
- **Unit** (`test/unit/threats/t847-trait-creatures.test.ts`): a sunken-halls map's stalker is on its vault's floor, asleep, a guardian of no cavern with its tile for home, through a save; asleep with a dwarf 14 tiles off, awake with one 11 off through the rock, and keeping its sealed vault; a wyrm-roost map's wyrm asleep in its roost, cavern three's, the only one; a map with neither trait has no creature entry. Three of the four fail on the base.
