# T-833 — Deep powder P5: the burst rune and blasting oil

**Closed:** 2026-11-29, in dc817b19, 74477a5e, 61496208, 61824482, c8285de8, 109ceb29.

**Source:** [Deep Powder and Sealed Vaults design](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-829 · **Status:** open

## Why

Two more ways to blast, each from a different place with a different price (design § 2a).

## What to do

- The burst rune at the runeforge: a line blast 1×1×5 that stops one tile into wardstone, Deep pressure as one worked deepsilver bar, immune to fire and water, spoiled half the time under skill 3.
- Blasting oil from caravans only (from Year 3, about 1 caravan in 6, one cask): as two kegs, not spoiled by water, set off when its carrier is hit, falls or is knocked down; the trade screen's line; the caravan that arrives a wagon short.
- Arenas for both.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **The rune is a stone block and a whole glowstone, not vials.** The design's "inscribes a stone block with a ground glowstone": `inscribe_burst_rune` takes 1 `stone_block` and 1 `rough_gem` of glowstone, which the runesmith grinds into the block, and makes 1 `burst_rune` of the block's stone (200 ticks, no quality, xp 10). No rune vial is burned: a glowstone is four vials' worth at the laboratory, which is the rune's price, and the design's pacing ("a runeforge, glowstone, and a runesmith of skill 3") holds.
- **A spoiled rune makes nothing.** The recipe's new `spoils` column, `under skill 3`, is `spoilsUnder: 3`: under that `runesmithing` the work spoils `RUNE_SPOIL_PERMILLE` (500) of the time, the stone and the glowstone are spent, the order counts the job and `RecipeSpoiled` is a note. It is a general column, drawn on 12's stream only by a recipe that has it, so no other recipe draws anything new.
- **A miner sets the rune, by the blast order.** `Designate { kind: 'blast', charge: 'rune', direction }`: the `pack_charge` job (mining labor) fetches the rune and sets it in a quarter of a day (`BURST_RUNE_SET_TICKS` 300), and its fuse burns the hour a charge's does with the same closed zone (the line's box and the ring of 2), so no one stands in the line when it goes. The runesmith makes it; the miner places it, as a miner packs the alchemist's kegs.
- **The direction is one of four, on the face's level.** `n`, `e`, `s`, `w` (north toward y 0), required. A rune does not cut up or down: a line 1 high is a passage, and a stair is still a miner's job. The line starts at the designated face and runs `BURST_RUNE_LENGTH` (5) tiles, each a floor of its rock.
- **Where the line stops.** It stops *before* a tile that holds (deepsilver, the map's bottom level: "the pale metal holds" as for a cube) and one tile *into* a material of `RUNE_STOP_MATERIALS` (`wardstone`): that tile is cleared and nothing past it. Wardstone was not on master when this began (T-831), so the rule reads the material by id and passes over one the content lacks; with T-831 merged, the test cuts a line into a wardstone wall and sees it clear the wall tile and stop.
- **Pressure when a rune is spent, not when it is made.** "Each rune spent adds Deep pressure": 03 emits `DeepsilverWorked` after the rune's `Blasted`, with deepsilver's own `runePressure` (one bar, 10) read from the metals table and the face as its tile, so 18's handler (and its emergence base when no deepsilver is mined) is the one worked bars use. A spoiled rune and a rune taken up again add nothing.
- **A rune never misfires and draws nothing.** The misfire roll is skipped for a rune (and for oil), so the `03.blast` stream sees no new draw. Fire and water do nothing to a rune, carried, laid or set: it carries no `powder` tag, and the hazards pass a rune's charge by.
- **Kegs in a rune's line join it.** A rune's line is a blast like any other, so a keg it reaches joins it and it goes off as their cube. A rune cut toward the powder store is a powder blast (fun-features).
- **The miner who set a rune is proud of it.** `lit_the_fuse` reads `cause` `charge` or `rune`: the rune has a fuse and a zone like a charge, and its miner walked out of it.
- **`Blasted` has two more causes.** `rune` (a note of its own: "A burst rune has cut a passage at … Something deep below heard it.") and `jolt` (an alert: "Blasting oil has gone off at … Its carrier was jolted."). A rune's `kegs` is 0.
- **Blasting oil is a keg of two.** The item `blasting_oil` ("cask of blasting oil", of the material `blasting_oil`, class `soil` so no caravan's class pool draws it, value 10 × mult 30 = 300 marks: more than ten powder kegs) is tagged `keg` and `oil`; facts' `kegsOf` counts it `OIL_KEGS` (2) wherever kegs count: a chain, fire and heat, a charge. A charge of oil is `charge: 'oil'` with 1 or 2 casks.
- **Oil does not misfire or drown, but fire still sets it off.** The design names water and the jolt; the misfire is black powder's (it is rolled from the miner's packing of powder), so packing a cask rolls nothing, and a charge of casks never drowns. It is oil: a fire or heat that sets a keg off sets a cask off.
- **The jolt.** A cask goes off where its carrier stands when the carrier takes a hit with an amount (`DamageDealt`), falls (`Fell`), is knocked down (`CreatureStunned`) or falls unconscious. 13 listens to those four events and looks only when the fortress has any oil. "Carries" is in its hands, in its own load (a pack animal's) or in a container it holds; a cask lying on the floor or at the depot is not jolted. So a blast's knock-down sets off the cask of a hauler in its ring, a chain the design did not name but its rule gives (fun-features).
- **The caravan's cask, on its own stream.** From Year 3, every civilization's caravan rolls once on `20.oil` after its goods are drawn: 167 per mille (about one in six) bring one cask, the last good of the list, as an extra good (no pack animal); one in four of those (`OIL_WAGON_LOST_PERMILLE` 250) arrive a wagon short. The stream is not asked for before Year 3. The goods, the extra goods (stream `25`), the trade stream and every other stream draw as they did, so nothing else in a list moves. A cask cannot be requested.
- **A merchant's cask is sealed until it is bought.** The first paired sweep found a Wildwood bearer's cask set off by a fire 101 ticks after the caravan arrived (seed p0-3, shift 0: the blast took the smelter and the script failed on its next order). A player cannot keep a caravan's path or depot clear of every fire, so a cask flagged `Merchant` is passed over by the fire and heat rule and by the jolt; it is the fortress's to worry about once bought (and a blast that reaches it still takes it in). The caravan's own risk is the wagon-short roll, which is the design's "lost a wagon to its own blasting oil on the road".
- **A wagon short loses the cask, not the goods.** "The caravan lost a wagon to its own blasting oil on the road" (`CaravanOilLost`, a note) means the caravan that rolled a cask arrives without it. Its other goods stay what they were, so a wagon short changes no draw and no trade.
- **The trade screen's line goes beside the cask's quantity**, in the alert colour, ahead of the scarcity and hospital marks, with the whole line as its tooltip where the column cuts it.
- **Stockpiles.** `powder/oil` and `powder/rune` are new leaves under `powder`, so no stockpile takes either until the player chooses the Powder preset; the panel's fire warning counts blasting oil (it goes off in fire), not runes.
- **The tool.** The blast panel gains `Charge [<] powder kegs [>]` (blasting oil, burst rune), `Casks [-] n [+]` for oil and `Facing [<] north [>]  a line 5 deep` for a rune; the map shows the rune's line in place of the cube.
- **The caravan's cask parts the sweep's timelines, and that is kept.** With the cask sealed, nothing in the three-year script's fortress can set it off or buy it, yet 20 of 80 timelines move: the trace sweep that rolls it and never spawns it moves none, so the cause is the item itself, an entity slot that every later creation would have had. Keeping the cask off the map until it is bought would need a merchant's good that is not an item; the moves are a parting of timelines (paired deaths −0.75 ± 2.03, living +2.75 ± 4.54, a pass), not a rule's cost, so the cask stays an item.

## Measured

- Arena (`test/perf/t833_rune_oil_arena.test.ts`, 24 trials a variant; [report](../../../reports/audits/2026-11-29-t833-rune-oil-arena.md)): the rune's line 5 tiles, 3 before deepsilver, 4 into a wardstone wall with the vault's bar untouched, never a misfire, +10 Deep pressure a rune; spoiled 9 and 14 of 24 at runesmithing 0 and 2 (23 of 48), 0 at 3; a cask set off by a fall 24 of 24, by a knock-down in another blast's ring 24 of 24 (102 tiles cleared, not 27), by a bear's hit 23 of 24, carried safely with no foe 24 of 24; a cask and a keg 3 kegs (75 tiles), two casks and a keg the cap (245); 76 casks rolled of 432 caravans from Year 3 (17.6%), 16 of them a wagon short.
- Paired sweep against `58dee237` (run 46286219414): run 46312000315 at `438ecc79`, 20 of 80 timelines moved, paired deaths −0.75 (± 2.03), living +2.75 (± 4.54), `pass`. Trace run 46312003079 (the cask rolled, never spawned): 0 of 80 moved. The first sweep (run 46289515965) and why the cask is sealed are in the report.
- Annual instrument: run 46312032256, pooled median 13, worst 9.75, living 154.88, `pass`.

## Follow-ups (T-NEW)

- [T-NEW: the gate doors witness](../../work/T-846-gate-doors-witness.md)

