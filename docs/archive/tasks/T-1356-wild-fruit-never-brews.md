# T-1356 — Wild fruit never brews: the still says "no plant" beside 334 sunfruit and cactus

**Closed:** 2026-12-18, in fc6b4a65c.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** done

## Why

In the desert fortress (seed `deep-8980-1`, Crackmoor at 29,7; Summer, Year 1) the dwarves had gathered 336 plants: 222 sunfruit and 114 barrel-cactus pulp. Drink was 0. I ordered "Brew drink ×10" at the still:

- The order picker said "Brew drink · no plant · takes plants you could eat (334 food, the hall eats 63 a season)".
- The order said "waiting for plant (0)", and its detail "Waiting for plant (334 available)".
- The still said "Still #1 is idle: no plant." every day.
- The food alert then warned "The brew drink order at any workshop will take 40 plants of the 92 food", for a brew that could never start.

`plants.md` § Brewing summary says these brew: `bramble_berry`, `sunfruit` → `strawberry_wine`; `frostberry` → `rootwine`; `barrel_cactus` (`cactus_pulp`) → `cactus_wine`. In the content (`src/content/plants.json`) the shrub rows `bramble`, `sunfruit`, `frostberry` and `barrel_cactus` have no `brew` field: only the crops do (`barley`, `strawberry`, `rye`, the cave crops). The shrub table in `plants.md` writes the brew inside the product column ("`plant_food` (`sunfruit`, …, brew `strawberry_wine`)"), and it seems the parser never carried it into a `brew` field.

There is a second gap: `src/systems/workshops/operate.ts` builds the `brewable` material list from plant **ids** (`materials.has(id)`). A shrub's fruit has its own material (`yieldMaterial`: `bramble_berry`, `cactus_pulp`), so even with `brew` set, bramble and cactus would not match. Sunfruit and frostberry match only because their material has the plant's name.

For a dry site this matters most. The site summary says "No water on the surface: drink what you bring or brew", and the only plants a desert gives are sunfruit and cactus. A taiga or forest fortress loses its frostberries and brambles to the same gap.

## What to do

- Carry `brew` into the shrub rows (`bramble`, `sunfruit`, `frostberry`, `barrel_cactus`) as the spec's summary says.
- Key the brewable list by the brewed **material** (the crop's own, or the shrub's `yieldMaterial`), not the plant id.
- Check the drink the still makes from each (`strawberry_wine`, `rootwine`, `cactus_wine`).

## Spec

- `docs/03-content/plants.md` (§ Shrubs, § Brewing summary).
- `docs/02-systems/12-workshops-and-professions.md` (§ Recipes: `materialProperty` brewable).

## Tests

- A unit test: a still with an empty barrel and 4 sunfruit brews strawberry wine; with 4 cactus pulp, cactus wine; with 4 bramble berries, strawberry wine.
- A content test: every plant row the Brewing summary names has a `brew`.

## Progress

- Done. The plants exporter reads a shrub's brew from its product cell (`brew \`id\``), so `bramble`, `sunfruit`, `frostberry` and `barrel_cactus` carry `brew`. The brewable list, the order's material choices and the still's output are keyed by the yielded material (`brewByMaterial` in `src/systems/workshops/operate.ts`): `sunfruit` and `bramble_berry` brew strawberry wine, `frostberry` rootwine, `cactus_pulp` cactus wine.
- Test: `test/unit/t1356-wild-fruit-brews.test.ts` (each fruit brewed at a still; every row of `plants.md` § Brewing summary matches).
