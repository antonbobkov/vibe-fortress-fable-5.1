# T-1049 — A load and the panels of one building (Workshop, Building, Depot)

**Closed:** 2026-12-08, in 0a5afa7a.

**Source:** [T-1031's work file](T-1031-look-panel-after-load.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1031 decided that a load opens without Look, as the tile, creature or item Look shows is not saved (24 § State). The Workshop, Building and Depot panels show one building too, and the save keeps only the panel's id (`UiState.panel`), not the building: `FortressScreen.workshopId` and the Building panel's subject are kept by the screen from the session before the load. A quick-load of the same fortress shows the same building again by chance (its id is the same); a load of another save from the Load screen shows that panel on whatever entity the old id names there, or on nothing.

## What to do

- Check what each of the three panels draws after loading a save made with it open, in the same fortress and in another one.
- Decide as T-1031 did (close the panel on load, as its subject is not saved), unless saving the subject is as small and worth it; write it into 24 § State beside Look's sentence, and make `Game.enterLoaded` do it.

## Tests

Unit: for each of the three, a save made with it open loads with the panel closed (or on its saved building); another panel comes back as before.

## Done

Checked: the Workshop panel kept the session's `workshopId`, the Building panel its subject, and the Depot panel fell back to the first depot, so a load of another save showed whatever the old id named there. Decided as T-1031: a load closes all three, on the saved centre (24 § State); saving the subject is not worth a save-format change. `Game.enterLoaded`; unit block T-1049 in `t1031-look-after-load`. Gates: lint, typecheck, content:check, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (2305 tests); CI run 48246034742 green, e2e: 55 passed; world hashes unchanged.
