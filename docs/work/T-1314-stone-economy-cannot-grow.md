# T-1314 — A stone-and-food fortress cannot trade its way up: crafts at 3 ☼, an anvil at 270 ☼

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 5) · **Size:** M · **Needs:** owner decision (balance) · **Status:** open

## Why

Hearthrest (Widerun, a temperate grassland, wood, sand and flux scarce, no ore found) did what the hints say: a craftsdwarf on stone crafts (keep 30), a mason on statues (keep 5) after studying Statuary, a still and a kitchen. Over four years:

- Wealth went 3,003 ☼ (Au Y1) → 3,388 (Sp Y2) → 3,535 (Wi Y3) → 3,733 ☼ (Sp Y4). No migrants after Autumn Year 1: "the hall is not yet wealthy enough (3,535 of 4,000 ☼)", or spirit only Fine.
- A stone ring, amulet or figurine is worth 1–4 ☼ to the merchants; a statue 13 ☼. A year of crafts and statues (51 items) fetched 195–255 ☼ (`trade-overpay-fair.webp`, `mountainhome-anvils.webp`).
- Prices on the other side: 5 iron anvils 1,350 ☼, 3 steel axes 1,152 ☼; 11 pine cages 1,323 ☼ (Hillfolk; 120 ☼ each, caged animals, see T-1315-caravan-cages-hide-animals); 12 barrels of strawberry wine 1,368 ☼. Meanwhile 125 bone arrows 18 ☼ and 5 iron bars 81 ☼.
- My request "anvil, high" was honoured each spring (4 then 5 anvils), so the Mountainhome's budget went on goods I could never buy.
- Clothing (39 items, 832 ☼) was the fortress's most valuable stock all game, from the embark.

So stone crafts are filler, not an export; the only big earners need metal or cloth, which this site doesn't have. Trade and wealth flatline, and with them migration.

## What to do

Owner decides; options:

- A. Raise stone crafts: craft base value ×3, or a quality step that matters more (a fine stone amulet 15 ☼), so a craftsdwarf earns a barrel of wine a season.
- B. Let statues and engraved goods carry the stone economy (statue value 12 → 30).
- C. A request at "high" for something worth more than the fortress could pay brings one of it, not five, and the panel says what a request will cost ("anvil: about 270 ☼").
- D. Keep it: a poor site is meant to be poor. Then the hints should say crafts are for small things and point to cloth, gems or metal.

## Spec

- `docs/03-content/items.md` (craft and statue values), `docs/02-systems/13-items-and-storage.md` § Value, `docs/02-systems/20-trade-and-caravans.md` § Requests.

## Tests

- After the choice: an economy probe on Actions (a stone site, four years) with wealth and trade totals by year.
