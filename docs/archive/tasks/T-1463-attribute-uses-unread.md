# T-1463 — Three attribute uses in 10 § Attributes are read by nothing: Strength's carry speed, Willpower's grief, Charm's trade

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [T-1402](T-1402-talk-relief-modifiers.md) (the Charm decision there) · **Severity:** bug, minor (the spec promises effects the game lacks) · **Size:** M · **Status:** open

## Why

10 § Attributes, Uses: "Strength scales melee damage and carry speed; … Willpower resists pain and grief; … Charm scales social relief and trade." T-1402 made Charm scale a talk's relief. Three clauses still have no reader:

- **Strength, carry speed.** The carry modifier (10 § Movement) halves speed for an item heavier than `HEAVY_ITEM_DENSITY × size`, by size only.
- **Willpower, grief.** Pain reads Willpower (`src/systems/health/tick.ts`, `pain × (100 − Willpower / 2) / 100`); no grief thought does (`friend_died`, `dwarf_died`, `buried_friend`, `memorial_placed` are scaled only by personality).
- **Charm, trade.** The trade's figures read the Broker's `trading` skill (20); no attribute.

## What to do

Decide each, implement or drop the clause. Suggestions, each a small mechanic with a trade-off:

- Willpower: scale the grief rows' value by `(100 − Willpower / 2) / 100`, as pain is, so a steady dwarf grieves three-quarters as much at Willpower 50 … (or by `(150 − Willpower) / 100`, so 50 keeps today's figures; the latter keeps the balance). A paired sweep: deaths move mood.
- Strength: the heavy-item threshold `HEAVY_ITEM_DENSITY × size × (50 + Strength) / 100`, so a strong hauler carries a boulder at full speed.
- Charm: drop "and trade" (the Broker's skill already carries it), or let the Broker's Charm shift the price margin a point or two.

## Spec

- `docs/02-systems/10-dwarves.md` § Attributes, § Movement; `docs/02-systems/15-happiness-and-morale.md` § Grief and burial; `docs/02-systems/20-trade-and-caravans.md`.

## Tests

One unit test per kept clause: two dwarves differing only in the attribute, the effect measured.

## Decision

- **Strength, implemented**: the carry threshold is `HEAVY_ITEM_DENSITY × size × (50 + Strength) / 100` (Strength 50 keeps today's), read for a carried corpse, the one carried thing with a weight (T-1418 row 1).
- **Willpower, implemented**: each grief thought (group `loss`, negative: `dwarf_died`, `friend_died`, `pet_died`, `child_died`, `unburied_dead`) is scaled × (250 − Willpower) / 200, the shape of Charm's talk term: 50 keeps the balance, 100 grieves 75%, 0 grieves 125%. The relief thoughts of the group are not scaled. Not swept (light-testing week): deaths move mood by at most a quarter either way.
- **Charm, dropped "and trade"**: the Broker's `trading` skill carries the trade's figures; 10 says so.
