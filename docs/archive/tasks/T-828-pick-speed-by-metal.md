# T-828 — Better metals make better picks

**Closed:** 2026-11-29, in b9ae3f9d, d678b6b3, c57f0689, 587cf9f5.

**Source:** [Deep Powder and Sealed Vaults design](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** S · **Needs:** — · **Status:** open

## Why

Weapons already scale with their metal's tier, but dig time ignores the pick: a copper pick digs as fast as a steel one (`src/systems/terrain/producer.ts`). The owner (2026-11-28): "generally, shouldn't better material picks/weapons be better?" Agreed: iron digs as today, and deepsilver is the best pick for all digging (design § 9, question 5).

## What to do

- Dig, channel, ramp, stair and remove work divide by the pick's metal factor: copper about ×0.85, bronze ×0.95, iron ×1.0 (today), steel ×1.15, deepsilver ×1.3. Put the factor on the metal rows (a `digMult` column, or derived from `tier`), not in code.
- The miner's panel and the pick's description show it ("digs 15% faster").
- Measure: this touches every sweep fortress that brings or buys a pick other than iron, so it gets a paired sweep and the instrument like any rule change.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **A `toolMult` column on every metal row**, not derived from `tier`: tier lumps gold, lead and tin (0) with each other and silver with copper (1), and a pick can be forged of any metal bar (`items.json` allows `metal`). Copper 0.85, bronze and bismuth bronze 0.95, iron 1.00, steel 1.15, star steel 1.20, deepsilver 1.30, as the design said; brass 0.85, silver 0.80, platinum 0.75, tin and zinc 0.70, electrum and pewter 0.65, gold, lead and bismuth 0.60. Named `toolMult`, not `digMult`, since the axe reads it too.
- **The pace scales the work's effort, in 11's job step, for every job whose tool is a pick or an axe** (`floor(effort × toolMult / 1000)`, before the crowd's share), not in 03's work times: one rule covers dig, channel, stairs, ramp, remove construction, cut ice and the axe's chop, and any later job that takes a pick. Iron's 1000 leaves the effort exactly as it was, so a fortress of iron tools plays tick for tick as before. The tool read is the one the worker holds (its `toolId`, else its weapon slot), the same one `hasTool` accepts.
- **The axe follows its metal too.** It is the same one line (the job's `tool`), and the owner's question was about better metals in general. The bucket (`clean_wound`) and the launcher (`hunt`) do not: a bucket's metal has no bearing on cleaning, and a launcher's metal already scales its damage.
- **The item's view says it**, a dim line after the enchantment line: "Digs 15% slower than an iron pick.", "Chops 15% faster than an iron axe."; none for iron. The miner's Equipment line links to the pick, so the panel reaches it in one click; the tile list is left as it was.
- **An immigrant's pick or axe is iron** (the orchestrator's decision, 2026-11-29): 21 gave a miner or woodcutter arriving while the fortress had fewer than `TOOL_STOCK_MIN` of the tool one of the first metal in registry order, which is bismuth, an accident of row order that T-828 made dig and chop at 0.60. A plain iron tool is the ordinary one, and it keeps the sweep's fortresses, whose tools are all iron, at today's pace. The rule is `IMMIGRANT_TOOL_METAL` = `iron` in 21 § Composition step 6; a hunter's crossbow and bolts keep the first compatible material. "The gold pick" stays in `fun-features.md`, reworded: a player can still forge a pick of gold, lead or bismuth.

## Measurements

- **Paired sweep** (T-819's rule), branch `54a0fef2` (run 46222806212) against its base `ce891b85` (run 46222804622, temporary branch `t828-base`): **pass**. 57 of 80 timelines moved; deaths +7.5 (± 7.54, 0.99 noises), living −7.75 (± 10.72, 0.72 noises), deaths rose in 17 seed-shifts and fell in 14 (0.54 noises). By peril: 0 −0.5 deaths, 2 −2, 4 +10 (± 6.17). Largest movers: `p4-1` shift 100 +19, `p4-4` shift 0 +11, `p4-3` shift 0 +9, `p2-1` shift 50 −9. Nothing reached 1.5 noises, so no trace was required, and none was made.
- **What moved the timelines** (first sweep, before the immigrant fix). Every sweep fortress plays the Balanced embark (two iron picks, one iron axe) and forges iron picks, so its own tools were unchanged; the guess was that the timelines parted at an immigrant's bismuth axe (Balanced always has fewer than two axes). The second sweep tests it.
- **The absolute deaths bound.** The branch's own pooled sweep is 140 deaths against the guarded bound of ≤ 132.5, so its sweep verdict job reads `blocked`. The base itself sits at exactly 132.5, the bound, so any change that moves the timelines by as much as the noise crosses it. The paired rule judges the change (testing-strategy.md § Judging a change by its paired seed-shifts); the bound is master's watch.
- **Instrument** (run 46222808395, `54a0fef2`): **pass**. Pooled median 13, worst 9.75, second-worst 11.38, living 155.38, wildlife-free 9.63, none extinct, no starved years, no need deaths (reference 12.94 / 9.63 / 10.5 / 151.88 / 9.38).
- **Unit**: a novice digs granite in 90 ticks with an iron pick, as before; copper, steel and deepsilver take iron's time divided by 0.85, 1.15 and 1.30, to within one tick; a copper axe chops at 1/0.85 of iron's time (`test/unit/jobs/t828-pick-speed-by-metal.test.ts`). The full local `npm test` passed (735 files) before the master merge.
- **Second paired sweep**, with immigrants' picks and axes iron (`c57f0689`, run 46240003173) against the same base run 46222804622: **pass**. Deaths −3 (± 11.53, −0.26 noises), living +29.5 (± 18.62, +1.58 noises, a gain), deaths rose in 16 seed-shifts and fell in 24. Pooled deaths are 129.5, back under the bound of 132.5, and the run's own verdict passes. Largest mover: `p4-1` shift 100, 12 → 45 deaths. Deaths did not rise, so no trace was needed.
- **The guess is neither confirmed nor ruled out.** 66 of 80 timelines still moved, more than the first time. Against the base, the fix does more than restore iron's pace. It also changes what an immigrant's tool is made of, from bismuth to iron. That changes the fortress's wealth and the pick a miner fights with (`weaponMult` 0.30 against 1.00), so the timelines part whatever the pace. A sweep that isolated the pace would need a base whose immigrants already bring iron.
- **Second instrument** (`c57f0689`, run 46248011361): **pass**. Pooled median 13, worst 9.75, second-worst 11, living 154.88, wildlife-free 9.13, none extinct.
