# T-1468 — The gallery's hatch is owed only once the gallery is closed: a siege soon after finds its stair open

**Closed:** 2026-12-22, in c62edebc3.

**Source:** [T-1466](T-1466-gallery-wall-breach.md) (t-followups-1222) · **Severity:** minor for the instrument · **Size:** S · **Needs:** a seed-shift that shows it, to trace before and after · **Status:** open

## Why

The three-year script asks for the gallery's hatch (`askGalleryHatch`) and places it over the stair (`keepGallery`) only once the gallery is `done` (its way in closed), after the stair has joined its room to the halls. Until a hatch is made and built, the room is open to the halls. On master `25ef4c79c`, `three-years-p4-4` at shift 100 closed its gallery on day 182, its hatch ordered at the forge that day; the alert rose on day 183 and the siege came on day 184. The trace (run 51204158619) logged no change of state of any hatch in days 175–190, and the siege came into the halls by the gallery's stair (46 dead). On master `f5ecd92b` the same seed-shift has its hatch built before day 180, so the case cannot be traced there.

## What to do

1. Ask for the hatch from the gallery's planning (phase `build`), so one is in hand when the stair is dug.
2. Dig the stair (phase `stair`) only with a hatch in hand, and place the hatch as soon as the stair's top is cut (phase `close`), with `galleryHatch` and `keepGalleryHatch` reading it from then. A fallback after some days without a hatch, so a fortress with nothing to make one of still joins its gallery.
3. A unit test, and a trace of a seed-shift that shows the gap, before and after; `sweep: batched`.

## Decision

2026-12-22, t-siege-tail-1222: done as the work file says, in `test/scenarios/three_years_army.ts` (script only, `sweep: batched`).

- `askGalleryHatch` owes the hatch from the gallery's planning (any phase), not its closing: no hatch built over the stair and none in the fortress's hands (`hatchInHand`, split out of it).
- `keepGallery` records the day the shell stands (`shellDay`, the start of phase `stair`) and asks for the stairwell only with a hatch in hand, or `GALLERY_HATCH_WAIT_DAYS` (8, *unmeasured*) after the shell stood without one, so a fortress with nothing to make one of still joins its gallery.
- The hatch is placed over the stair once the stair joins (phase `close`), and `galleryHatch` (so `keepGalleryHatch`) reads it from `close` on, before the way in is closed.
- Not traced before and after on a seed: the work file's case (`three-years-p4-4` at shift 100 on `25ef4c79c`) no longer shows the gap on master, as it says. Test: `test/unit/t1468-gallery-hatch-before-stair.test.ts` (asked from the planning; the stair waits for a hatch, then is dug; the hatch goes on at the joining and is held in phase `close`; the stair is dug without one after the wait). The re-runs of T-1471 (`three-years-p4-3` at shift 150) and the breakers probe ran with it.

Gates: ci.yml 51270629010 green on `b2485127e` (e2e: 64 passed); `sweep: batched` (script and probe only).
