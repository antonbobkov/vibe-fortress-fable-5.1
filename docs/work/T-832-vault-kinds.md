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

## Decisions made in the work

- **A vault's kind moves no vault.** Every vault still draws a treasure vault's treasure right after its place, as T-831 drew it for every kind; after the last vault, each vault in turn makes its contents of that treasure by its kind, with the few draws its kind needs (the relic, the extra bars). So every vault lies where T-831 laid it, a treasure vault holds the same treasure, and a map's tiles are the same (`t495`'s map hash and the world-hashes golden do not move). A unit test generates twelve wealth-4 maps with and without the kinds built and compares them.
- **Everything a kind brings is laid when it opens, nothing at generation.** The water, the guardian and the Hollow all come on 03's tick after the chamber is opened (the guardian and the Hollow through 18's answer to `VaultOpened`). A shut vault has no creature, no water and no item, so no other draw or entity id of a map moves: a map whose vaults stay shut plays as before, which the paired sweep shows (Measurements).
- **The king's tomb** holds a coffin (superior, of the stone round the vault) on the chamber's middle tile, the relic on it, and the treasure's gold goods as the king's; its deepsilver and gems are not laid. The relic is a masterwork deepsilver great axe, warhammer, short sword, maul or pike (half the time) or a masterwork gold crown: a new item, `crown` (×50, quality-bearing, no recipe makes one), so both are about 15,000 marks, the fortress's richest item. It is named by two hall-name words ("Grimsong"); the name is a new optional field, `Item.name`, which the look panel says first ("Grimsong, deepsilver warhammer") and the opening line names.
- **"A dwarf who likes its kind is glad" is not built.** Dwarves have no likes in this game (15 lists preferences as an extension point), so there is nothing to be glad by. It goes to a follow-up with preferences (T-NEW below).
- **The guardian wakes when the tomb opens, on the coffin.** Laid asleep at generation it would take an entity id and be a creature in a cavern band; laid at opening it is awake at once ("the guardian wakes"). It is a cavern monster of no cavern (tier 0, so no cavern counts, wakes or respawns it) with a home, `Hostile.home`, the tomb's middle tile, saved with the component: it hunts the nearest fortress creature it can walk to within `VAULT_GUARDIAN_REACH` (12) of its home, keeps a target it has, and otherwise walks home and keeps to it. A cavern monster's rules would have sent it wandering the cavern bands, or up any corridor into the fortress.
- **The vault warden** (new, `V` in `ward_violet`): a humanoid of size 200, speed 0.15, glaive edge 36 and slam blunt 28, armour 14, breaks doors, magma-safe, never flees. The first try (size 150, armour 10, attacks 30 and 22) died in 149 ticks to three proficient steel spearmen without a wound; the arena below measures the kept one.
- **The drowned vault's water is let in when it opens:** every open tile of its chamber, both levels, at 7, written by 03 and given to 04 in the tick's `TilesChanged` batch, which wakes it. 04 then lets it out as any water. A dig or blast through a side wall at the floor floods the passage; a hole in the roof lets out none of it (water does not rise), rather than the design's "drains it more slowly"; the treasure then stays under water. Its renown is not a treasure vault's (the design gives renown to the treasure vault).
- **The Hollow vault** holds a treasure and 6–10 deepsilver bars more ("the richest deepsilver"). Opening it makes the chamber's middle tile the newest emergence base and adds 6 × `DEEP_PRESSURE_PER_TILE` (60) through `addDeepPressure`, so a threshold it crosses emerges inside the vault. When it crosses none (the Deep already between two thresholds), the vault brings an emergence of its own there all the same, the row of the Deep's level then (level 1's at least), with no `DeepStirred`: the design's "a Hollow emergence comes up inside the vault" holds whatever the gauge. Wardstone, like deepsilver, is neither cracked nor walked through by an emergence, so the Hollow-born come up on the vault's floor and leave by the way in, and the vault stays the base.
- **The carvings** say each kind: the tomb's "mourned a king here, and set a guard to sleep beside him", the drowned vault's "sank what they shut in here under the water", the Hollow vault's the design's warning and "Opening it wakes the Hollow." Every opening is an alert, as the treasure vault's: the Hollow's own lines (`DeepStirred`, `MonsterEmerged`) are danger already.
- **`VaultOpened`** carries `centre` (the chamber's middle floor tile) for every kind, and a tomb's `species` (its guardian) and `relic`, `relicType`, `relicMaterial`.
- **The perf suite of `measure.yml`** (one perf file with its env vars) is T-824's commit `a26edeab`, cherry-picked unchanged, so the arena and the probe run on GitHub before T-824 lands.
