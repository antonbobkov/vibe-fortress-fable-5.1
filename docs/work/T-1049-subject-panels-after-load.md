# T-1049 — A load and the panels of one building (Workshop, Building, Depot)

**Source:** [T-1031's work file](../archive/tasks/T-1031-look-panel-after-load.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1031 decided that a load opens without Look, as the tile, creature or item Look shows is not saved (24 § State). The Workshop, Building and Depot panels show one building too, and the save keeps only the panel's id (`UiState.panel`), not the building: `FortressScreen.workshopId` and the Building panel's subject are kept by the screen from the session before the load. A quick-load of the same fortress shows the same building again by chance (its id is the same); a load of another save from the Load screen shows that panel on whatever entity the old id names there, or on nothing.

## What to do

- Check what each of the three panels draws after loading a save made with it open, in the same fortress and in another one.
- Decide as T-1031 did (close the panel on load, as its subject is not saved), unless saving the subject is as small and worth it; write it into 24 § State beside Look's sentence, and make `Game.enterLoaded` do it.

## Tests

Unit: for each of the three, a save made with it open loads with the panel closed (or on its saved building); another panel comes back as before.
