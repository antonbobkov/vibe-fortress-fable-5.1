# T-830 — Deep powder P2: hazards and second uses

**Closed:** 2026-11-29, in 945ef275, 9684c878, 5152346a.

**Source:** [Deep Powder and Sealed Vaults design](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-829 · **Status:** open

## Why

The same drawbacks as the Gloam's kegs, and reasons to make nitre and brimstone without blasting (design § 2b, § 4).

## What to do

- Wet powder, fire and heat, chains of kegs up to the cap, powder off by default in stockpiles, the stockpile panel's warning and the hint.
- Nitre as fertiliser (counts twice) and as a meat cure at the kitchen; brimstone salve (infection); fire arrows and bolts at the bowyer; brimstone as a fire stone at the runeforge (about two thirds of garnet's power).
- Arenas: a keg by fire and by magma; chains of 1, 3 and 10 kegs; salve against infection. A paired sweep if the script's food or medicine is touched.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **`POWDER_IGNITE_C` is 100 °C, not 150.** 05's model never brings a tile beside magma to 150 at the depths a fortress works: in the arena a floor tile beside a 3×3 magma pool is 130 °C at z 25 and 136 at z 10, one two tiles off 70 and 76. At 150 no keg would ever go off beside magma. At 100 a tile beside a pool goes up and one two tiles off does not; no other source (a fire's +60, a warm spring's +25, the hearth) reaches 100 under the clamp.
- **A fire is a burning tile or a building tagged `fire`.** The design names the forge, the kitchen, the wood furnace and magma as what to keep powder from, but 05 gives workshops no heat. The new building tag `fire` (wood furnace, smelter, forge, kitchen, still, kiln, smokehouse, their magma variants, the hearth) makes a built one's footprint a fire, always, lit or not, so the stockpile warning and the hazard read the same thing and the player can see the rule. Magma is the heat rule's. A fire reaches 2 tiles (Chebyshev) on its level and the levels above and below.
- **The hazards live in 13 for loose powder and in 03 for charges, from one module.** `terrain/powder.ts` holds the rules (`fireTiles`, `nearFire`, `powderIgnitesAt`, `powderWetAt`, `chargeDrowned`); 13's items tick applies them to every item tagged `powder` (it has the type index; a fortress with none looks at nothing), 03's tick to the packed charges, and 24's warning and hint read `nearFire`. Every blast still goes through `terrain.blast`.
- **Chains are in the blast itself.** `joinChain` runs first in `detonate`: kegs lying on the shape's tiles, kegs carried by a creature standing on them and packed charges in it join, the shape becomes a cube of the joined strength, and the grown cube is looked at again until nothing joins or it reaches the cap; the cap's cube is looked at once more so no charge survives inside it. A misfire's slab and a bag's face blast join from 0 kegs of their own. Ten kegs as a five-by-two stockpile chain to the cap and leave the four outside it (arena).
- **A bag of powder goes off as a misfire's face blast; a keg as a cube of its kegs.** The design's "the misfire's small blast": the `face` shape on the bag's own tile. A keg's blast stands on its tile's level, as a charge's does, so a stockpile fire opens the hall above and around it and digs no pit.
- **Wet.** Any water (level 1 or more) on the tile of lying powder spoils it; carried, water of `POWDER_WET_CARRY_LEVEL` 4 (past a wade) on the carrier's tile; a bag, not a keg, also on rain-wet ground (06's `wet` flag). It becomes the new item `wet_powder` (worth nothing, `powder/wet`, of `blasting_powder`), a keg's `KEG_WET_POWDER` 5 units, its barrel lost; `PowderSpoiled` is a note. The Powder preset takes `powder` (wet powder too, so it can be cleared away); the warning and hint read only blasting powder and kegs.
- **A drowned charge.** Water at level 1 or more within 1 tile of the face on its level drowns a packed charge, lit or not, at any time before its blast (`ChargeDrowned`, an alert): it is taken up, its zone opens, its kegs are lost. Kegs being packed are items and follow the item rule: in the arena, water standing on the packer's tile spoiled the delivered keg and the charge was never packed. A charge near a fire or that hot goes off at once (`cause` `fire`).
- **`Blasted` has a fourth cause, `fire`** (stored or carried powder, or a charge, set off by fire or heat), announced as an alert of its own.
- **Powder off by default.** The Everything preset already left `powder` out (T-829); a Powder preset is added, and the spec says so. No stockpile takes powder until the player chooses it.
- **Nitre counts twice through a new item tag.** `nitre` carries `fertilizer` and `strong_fertilizer`; a crop planted with one records `Crop.fertilizedTwice` and yields twice `FERTILIZER_YIELD_BONUS`. A plot with fertilize on takes whichever fertilizer the search finds first, nitre among them.
- **Nitre cures meat at the kitchen by recipes of its own** (`cure_meat_nitre`, `cure_fish_nitre`, the salt recipes' numbers), not by widening the salt input to a tag: the three-year script's kitchen orders keep the same recipes and search the same items. The design's "a cured-meat preference" is left out: there is no sausage preference to hang it on.
- **Brimstone salve is the laboratory's** (`make_salve`, 1 brimstone ore and 1 tallow, 2 salve of `brimstone`, 120 ticks). In 17's terms: a `clean_wound` made for an infected wound while a salve is to be had takes the salve in place of the brightleaf, salve first, and its cure comes in half the time (`INFECTION_CURE_DAYS` × a day / 2); a serious or grievous burn's `dress_burn` made while a salve is to be had takes one beside its dressing, and the burn (`Wound.salved`) is rolled for infection at half the chance. A light burn takes none (it is never rolled), nor a honeyed one (it is cleaned). Hospitals keep salve by a new supply, `salve`, default 0.
- **Fire arrows are a setting, 25 at a time.** The bowyer's fire ammunition is the enchantment row `fire_tipped` (stone brimstone, no vials, workshop `bowyer`, `extra_damage` 3 ember and `ignite` at 100%), so it reuses the settings' machinery: 25 bolts or arrows and one brimstone, not the design's 10. A hit sets the target's tile alight when it can burn (05's `burnableTile`), and a miss sets alight the ground it lands on (the new `igniteWhereItLands`, from 16's three miss paths); the burn wound is the ember extra hit. `Mishap` has a new kind, `fire_ammo`, with its own line. A fire-ammo hit on a creature that carries powder does not set it off unless its tile burns (then the powder rule does): left for T-826's crew.
- **Brimstone as a fire stone.** A stone of class `ore` is set as 1 `ore` of it (`stoneInput`), so wands, staffs and settings take raw brimstone. Rows at about two thirds of garnet: `emberbolt_brimstone` (base 12 against 18), `ember_brimstone` (5 against 8), `ember_ammo_brimstone` (4 against 6) and `emberward_brimstone` (67% of a fire through against 50%), with garnet's vials. A generated recipe whose suffix an earlier row has names its stone ("Wand of embers (brimstone)").
- **No old battlefield holds a brimstone wand.** Stage 10 drew a dead runecaster's stone among every spell row's stone; a new row would have changed that draw on every `old_battlefield` map. The draw now takes the gem stones only, the same list as before.

## Measured

- Arena (`test/perf/t830_powder_arena.test.ts`, 24 trials a variant; [report](../../../reports/audits/2026-11-29-t830-powder-arena.md)): a powder stockpile 2 tiles from a kitchen went off 24 of 24 times (the kitchen gone, hauler and cook down), 3 tiles off 0; a keg beside magma 24 of 24 (130 °C), two tiles off 0 (70 °C); chains of 1, 3 and 10 kegs cleared 27, 75 and 245 tiles; water at a lit fuse drowned 23 of 23 charges; a salved burn was infected 12 of 24 times against 20 (deaths 2 against 7), and salve cured an infection in 1.6 days against brightleaf's 3.1; a fire bolt on a wooden floor burned 17 of 24 targets and lit about two fires a shot, on stone none; brimstone's Emberbolt did 0.61 of garnet's damage.
- Paired sweep against `0d01ece6` (run 46243608083): run 46247743763 at `945ef275`, **0 of 80 timelines moved**, paired deaths 0, living 0, `pass`.
- Annual instrument: run 46247746461, pooled median 13, worst 9.75, living 155.38, `pass`.

## Follow-ups (T-NEW)

- [T-NEW: a fire hit sets off the powder its target carries](../../work/T-840-fire-hit-sets-off-carried-powder.md)
