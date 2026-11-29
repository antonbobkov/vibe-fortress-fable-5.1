# T-828 — Better metals make better picks

**Source:** [Deep Powder and Sealed Vaults design](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** S · **Needs:** — · **Status:** open

## Why

Weapons already scale with their metal's tier, but dig time ignores the pick: a copper pick digs as fast as a steel one (`src/systems/terrain/producer.ts`). The owner (2026-11-28): "generally, shouldn't better material picks/weapons be better?" Agreed: iron digs as today, and deepsilver is the best pick for all digging (design § 9, question 5).

## What to do

- Dig, channel, ramp, stair and remove work divide by the pick's metal factor: copper about ×0.85, bronze ×0.95, iron ×1.0 (today), steel ×1.15, deepsilver ×1.3. Put the factor on the metal rows (a `digMult` column, or derived from `tier`), not in code.
- The miner's panel and the pick's description show it ("digs 15% faster").
- Measure: this touches every sweep fortress that brings or buys a pick other than iron, so it gets a paired sweep and the instrument like any rule change.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **A `toolMult` column on every metal row**, not derived from `tier`: tier lumps gold, lead and tin (0) with each other and silver with copper (1), and a pick can be forged of any metal bar (`items.json` allows `metal`). Copper 0.85, bronze and bismuth bronze 0.95, iron 1.00, steel 1.15, star steel 1.20, deepsilver 1.30, as the design said; brass 0.85, silver 0.80, platinum 0.75, tin and zinc 0.70, electrum and pewter 0.65, gold, lead and bismuth 0.60. Named `toolMult`, not `digMult`, since the axe reads it too.
- **The pace scales the work's effort, in 11's job step, for every job whose tool is a pick or an axe** (`floor(effort × toolMult / 1000)`, before the crowd's share), not in 03's work times: one rule covers dig, channel, stairs, ramp, remove construction, cut ice and the axe's chop, and any later job that takes a pick. Iron's 1000 leaves the effort exactly as it was, so a fortress of iron tools plays tick for tick as before. The tool read is the one the worker holds (its `toolId`, else its weapon slot), the same one `hasTool` accepts.
- **The axe follows its metal too.** It is the same one line (the job's `tool`), and the owner's question was about better metals in general. The bucket (`clean_wound`) and the launcher (`hunt`) do not: a bucket's metal has no bearing on cleaning, and a launcher's metal already scales its damage.
- **The item's view says it**, a dim line after the enchantment line: "Digs 15% slower than an iron pick.", "Chops 15% faster than an iron axe."; none for iron. The miner's Equipment line links to the pick, so the panel reaches it in one click; the tile list is left as it was.
- **Immigrants' bismuth tools are kept and logged as fun** ("The gold pick" in `fun-features.md`): 21 gives an arriving miner or woodcutter a tool of the first metal in registry order, bismuth, when the fortress has fewer than two. Whether that should be copper is [T-NEW-immigrant-tool-metal](T-NEW-immigrant-tool-metal.md).
