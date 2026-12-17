# T-1314 — A stone-and-food fortress cannot trade its way up: crafts at 3 ☼, an anvil at 270 ☼

**Closed:** 2026-12-17, in b6b709413.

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

## Decision

2026-12-17, by the orchestrator: options A and C, not B or D.

- A: craft values doubled, figurine 3 → 6, ring 2 → 4, amulet 3 → 6 (every material: a common granite figurine 12 ☼, fine 18, masterwork 60). The before-probe's first-year dedicated crafter made 39–72 stone crafts a season worth 74–269 ☼ (value when made); Hearthrest's part-time crafter on a keep-30 order sold about 60 ☼ a season, and a barrel of drink costs 66–100 ☼ (Hillfolk 66, Mountainhome 76, Wildwood 100), so doubling puts that crafter's season at about a barrel. The global quality table (12 § Quality) is not changed: it moves every good's value (meals, furniture, arms) and with it wealth-gated migration; a craft-only quality curve is a follow-up, [T-NEW craft quality curve](../../work/T-1331-craft-quality-curve.md).
- C: a request whose one draw's price is more than the fortress's trade of the last year (the valuation it gave in the last `DAYS_PER_YEAR` days, at least `REQUEST_AFFORD_MIN` = 100 ☼) comes once. The Civilizations panel says under the request rows what the chosen request roughly costs ("anvil: about 270 ☼.") and, when that is more than the hall can afford, "More than our 255 ☼ of trade this year: one lot comes."

## Progress

- 2026-12-17: done as decided. Probe `test/perf/t1314_economy_probe.test.ts` (temperate grassland, mixed geology, four years) run before and after on Actions. Tests: `test/unit/trade/t1314-requests-afford.test.ts`, `t640-long-lists` (the cost line), `valuation.test.ts` (the worked example at 18 ☼ a fine figurine).
- 2026-12-17, the probe (temperate grassland, four years; wealth, then stone crafts made that year and their value, trade given/taken):
  - three-years-p0-1 before (run 50038962655): year 1 30,801 · 216 crafts 648 ☼ · 8/4; year 2 82,796 · 3,654 ☼ · 2,151/1,865; year 3 93,685 · 13,036 ☼ · 10,307/8,967; year 4 114,759 · 19,063 ☼ · 17,329/15,129.
  - three-years-p0-1 after (run 50058806413): year 1 30,840 · 270 crafts 1,764 ☼ · 311/262; year 2 88,467 · 7,353 ☼ · 3,756/3,193; year 3 100,039 · 11,943 ☼ · 5,895/5,040; year 4 129,697 · 17,637 ☼ · 9,376/8,181.
  - three-years-p0-3 before (run 50038948259): year 1 25,481 · 545 ☼ · 8/4; year 2 78,572 · 2,661 ☼ · 2,095/1,818; year 3 94,614 · 11,106 ☼ · 6,924/6,029; year 4 118,772 · 21,120 ☼ · 20,822/18,157.
  - three-years-p0-3 after (run 50058790085): year 1 22,823 · 1,056 ☼ · 165/137; year 2 63,799 · 5,487 ☼ · 2,254/1,956; year 3 91,099 · 16,530 ☼ · 3,960/3,439; year 4 125,655 · 32,100 ☼ · 12,599/11,012.
  - The first year's caravans now trade (they took 4 ☼ before, 137–262 ☼ after): a lone crafter's first seasons are worth 144–369 ☼, two to five barrels of drink (66–100 ☼). Later years' trade is lower after because the Wildwood stops coming: the scripted trader offered it a first big lot full of wooden goods and its standing fell to −68/−76 at once, healing 3 a year ([T-NEW wildwood wood offer uncapped](../../work/T-1333-wildwood-wood-offer-uncapped.md)). Mountainhome and Hillfolk standing reached +8 to +10 by year 4 (+5 before).
