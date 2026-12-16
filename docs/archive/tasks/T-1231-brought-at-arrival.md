# T-1231 — A party's brought workshops are known from the arrival, not from the first tick

**Closed:** 2026-12-15, in 6ecb9b2fd.

**Source:** [T-1230-four-benches-embark-screen](T-1230-four-benches-embark-screen.md) (found by its e2e, `test/e2e/embark-custom.spec.ts`) · **Size:** S · **Status:** open

## Why

With studies on, a new game starts paused at the wagon. 12 runs the party's bringing check when it hears `Embarked`, and that event is delivered on the first tick. So until the player unpauses, a fortress whose embark screen said "The party brings: Mechanic's workshop" does not know the mechanic's workshop yet: `workshops.knowsWorkshop('mechanic')` is false right after the arrival and true after one tick. A player who opens the Build list before unpausing sees the brought workshop under "To work out", and the `WorkshopBrought` alert comes only once time runs. The embark-custom e2e steps one tick before it reads the readers.

## What to do

Run the party's bringing check at the arrival itself, when the study state begins (`WorkshopsSystem.beginStudiesAtArrival`, as `beginStudies` does for a scenario), so the fortress knows its brought workshops on the first frame; keep the `Embarked` check as a no-op for types already known. Decide whether the `WorkshopBrought` alerts should still show in the log at the arrival. Spec: 12 § Studies, Brought ("the check runs … on `Embarked`") and 02 § Arrival step 7.

## Tests

A unit test: a new game with studies and a party member at mechanics 5 knows the mechanic's workshop before any tick. The world hashes and goldens of new games with studies on may move (the event's tick); re-pin them on purpose.

## Decision

- **The check runs at the arrival.** `WorkshopsSystem.beginStudiesAtArrival` begins the study state and runs the party's bringing check at once, as `beginStudies` does for a scenario; the check on `Embarked` finds the types known and does nothing more.
- **The alerts stay.** The `WorkshopBrought` events are queued at the arrival with `Embarked`, so they are dispatched, and shown in the log, with the first tick, as the arrival's own lines are: the player who unpauses reads "Kadol knows mechanics…" beside the arrival, and the Build list already agreed with the embark screen before that.

## Progress

Done. The world hash of a new game with studies moves only at the arrival itself, before any tick (its study state now holds the brought types): the three-year fortress at `three-years-p2-3`, peril 2, hashes `c092ea46…` at the arrival on this branch against `30aca054…` before, and the same `0bfb78a5…` after its first tick and `325b9984…` on day 3. No golden, pinned hash or trace moved (CI 49576456190 green).
