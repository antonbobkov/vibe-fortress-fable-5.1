# T-1243 — The kiln's study asks for "1 load or block"

**Closed:** 2026-12-15, in c840beb5e.

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

The mason's workshop panel lists the Kiln under To work out as "Kiln · no load or block". Its foot reads "Lets the hall build a kiln. A trial uses 1 load or block and adds 10 points. Runa Coalmark would need 6 more trials." (`reports/audits/2026-12-15-playtest-14/kiln-load.webp`). The Build list's To work out rows use the same input words.

"Load" here is the item `soil_load`, whose name in `src/content/items.json` is just "load". A load with a material reads well ("clay load", "silt load"), but a recipe input or a study's trial names the item without its material, and "a load" says nothing. A new player on a wetland site with clay, silt and peat soil, which is exactly the kiln's site, cannot tell that digging soil is what this study wants. "Block" is clear by comparison ("stone block" elsewhere).

## What to do

- Where an input names `soil_load` without a material (study rows and feet, recipe needs, "no …" reasons, the Add order picker, job-wait lines), say "load of soil" ("1 load of soil or block", "no load of soil or block").
- Better, if the input is meant for clay: say "clay or soil load". The kiln's study and its pottery recipes accept any `soil_load` (`docs/03-content/workshops-and-recipes.md` § Studies, `ws_kiln`).
- A material-named load ("clay load") stays as it is.

## Spec

- `docs/03-content/workshops-and-recipes.md` § Studies, or the item's row: the name an input uses for `soil_load` when it has no material.
- The strings index (`docs/03-content/ui-keymap-and-screens.md`), if a new string is needed.

## Tests

A UI test: the mason's panel in a studying fortress. The Kiln's row reads "no load of soil or block", and its foot "A trial uses 1 load of soil or block". The same for a recipe that takes `soil_load` in the Add order picker.

## Decision

- A `soil_load` named without its material is a "load of soil" ("loads of soil"), from a new content table, `items.md` § Names without a material (fields `bare` and `barePlural`). Every place that names an item type without a material uses it (`itemName`): study rows and feet, the Build list, recipe needs, "no …" reasons and job waits. So the kiln reads "no load of soil or block" and "A trial uses 1 load of soil or block".
- Not "clay or soil load": any soil load does for the kiln's study, so "load of soil" is the true name. A load with its material is unchanged ("clay load").
- Spec: `items.md` § Names without a material; `workshops-and-recipes.md` § Studies (how a trial is named); `content-rows.md` (the two fields).
