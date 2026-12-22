# T-1429 — Lists that read A to Z, then add later rows at the end

**Closed:** 2026-12-22, in bfe023100.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding D · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

Several lists are in A-to-Z order, then end with rows added by later content. A player looking for the kiln looks between the jeweler's workshop and the kitchen, and it isn't there:

- **Build › Workshops** (both modes, `build-workshops`): Bowyer's … Tannery, Wood furnace, then **Laboratory, Runeforge, Kiln, Smokehouse**.
- **Workshop › recipes, Furniture** (carpenter, `workshop`): … Hatch, Nest box, **Wooden spikes**, Table, Weapon rack, **Bed (straw), Beehive**. `panels.md` § Workshop keeps "the content recipe order inside each category", and the content file has the late recipes last.
- **Orders › material filter** (`orders-material`): the metals and stones A to Z, then **zinc, ironwood, horn, ivory, giant bone, pewter**.
- **World map › filter and legend** (`front-*/world-map-filter`, `world-map-legend`): the biomes are in internal id order (`temperate_forest` and `temperate_grassland` after `taiga`), so "forest" and "grassland" come after "taiga" in the words the player reads.

None of this breaks a spec line, since the specs say "content order" or say nothing. It reads like a list that someone forgot to sort.

## What to do

- Sort each of these lists by the words shown, in the player's language, at draw time: the Build list's entries within each group, recipes within each output category (locked `○` rows still last, as now), the material filter within each class, and the biomes by display name.
- Or keep content order, and fix the order in the content files (`workshops`, `recipes`, `materials`) so that content order is A to Z. That is cheaper, but the next added row breaks it again. A `content:check` rule would hold it.
- Say which in `panels.md` (Build list, § Workshop, § Orders) and `menus-and-world.md` (§ World map).

## Spec

- `docs/04-implementation/ui-screens/fortress-screen.md` § Build tool.
- `docs/04-implementation/ui-screens/panels.md` § Workshop (recipe order), § Orders (material filter).
- `docs/04-implementation/ui-screens/menus-and-world.md` § World map (filter and legend).

## Tests

- A unit test per list: the rows' display names, by group, are in sorted order (with `○` recipes last).

## Decision

Lists the player reads by name are sorted A to Z by the words shown, at draw time, so a row added by later content stands among the others: Build's lists in each category but Constructions (whose content order starts with the floor and keeps the three stairs together, and which `c` then `Enter` relies on to place a floor), a workshop's recipes inside each category (and each part of the study list), Add order's recipes inside each category (a filter's matches by rank first, then A to Z), the `[f]` material list (any, the classes, then each class's materials A to Z; a still's plants A to Z), and the world map's biome filter and legend. The content tables keep their order; Build's category icons keep the content order. One comparer (`src/ui/words-order.ts`, `localeCompare` in English, case and accents ignored) does it everywhere. Spec: `ui-screens/fortress-screen.md`, `ui-screens/panels.md`, `ui-screens/menus-and-world.md`. Test: `test/unit/ui/t1429-lists-in-order.test.ts`.
