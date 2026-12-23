# T-1468 — The gallery's hatch is owed only once the gallery is closed: a siege soon after finds its stair open

**Source:** [T-1466](../archive/tasks/T-1466-gallery-wall-breach.md) (t-followups-1222) · **Severity:** minor for the instrument · **Size:** S · **Needs:** a seed-shift that shows it, to trace before and after · **Status:** open

## Why

The three-year script asks for the gallery's hatch (`askGalleryHatch`) and places it over the stair (`keepGallery`) only once the gallery is `done` (its way in closed), after the stair has joined its room to the halls. Until a hatch is made and built, the room is open to the halls. On master `25ef4c79c`, `three-years-p4-4` at shift 100 closed its gallery on day 182, its hatch ordered at the forge that day; the alert rose on day 183 and the siege came on day 184. The trace (run 51204158619) logged no change of state of any hatch in days 175–190, and the siege came into the halls by the gallery's stair (46 dead). On master `f5ecd92b` the same seed-shift has its hatch built before day 180, so the case cannot be traced there.

## What to do

1. Ask for the hatch from the gallery's planning (phase `build`), so one is in hand when the stair is dug.
2. Dig the stair (phase `stair`) only with a hatch in hand, and place the hatch as soon as the stair's top is cut (phase `close`), with `galleryHatch` and `keepGalleryHatch` reading it from then. A fallback after some days without a hatch, so a fortress with nothing to make one of still joins its gallery.
3. A unit test, and a trace of a seed-shift that shows the gap, before and after; `sweep: batched`.
