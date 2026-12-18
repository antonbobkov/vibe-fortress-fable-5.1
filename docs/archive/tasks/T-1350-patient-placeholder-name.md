# T-1350 — "{dwarf} is wounded and needs care." in the log after a mass-casualty raid at 4×

**Closed:** 2026-12-17, in 718424246.

**Source:** play-test 25 (`reports/audits/2026-12-17-playtest-25.md`, finding 3) · **Size:** S · **Needs:** the announcement's names · **Status:** open

## Why

Loaded `three-years-p2-3-day336.deepholm` (Measure run 50169136324) and played at 4×. A Gloam raid of 31 came on Spring 2, Year 4 and killed 14 dwarves in two days. The log then held the line "{dwarf} is wounded and needs care. x2" on Spring 2 and again on Spring 3. The placeholder was never filled (`log-placeholder.webp`); `[Enter]` on the line said "No place to go to."

`announce.patient_admitted` is filled by `Announcements.params` (src/ui/announcements.ts), which names `dwarf` from the event's `id` through `readers.entities.get(id, C.Creature)`. `PatientAdmitted` carries no name. My guess: the patient was admitted and died in the same batch of ticks (at 4× several ticks run before the UI hears them). Its entity was gone when the line was made, so no name was found. Deaths and lost limbs carry the name in the event for this reason. It might instead be an animal patient (cats and dogs lost limbs in the same raid); check which.

## What to do

- Reproduce on that save at 4× (Spring 2–3, Year 4) and find which ids miss.
- Carry the name in `PatientAdmitted`, as `CreatureDied` and `LimbLost` do, or drop a line whose subject is gone.
- More generally, make `strings.get` never show a raw `{placeholder}` in play: fall back to "A dwarf", and fail a test.

## Spec

- `docs/02-systems/17-health-and-medicine.md` (events emitted, the patient line).
- `docs/02-systems/24-ui-and-input.md` § Announcements and the log.

## Tests

- A unit test: a `PatientAdmitted` whose creature is destroyed before the UI hears it still names it, or says nothing.
- A strings test: no announcement in a scripted raid shows `{`.

## Progress

- Cause: a `PatientAdmitted` heard by the log after its patient died in the same batch of ticks. The announcement read the name from the dead entity, found none, and left `{dwarf}` in the line. A probe (`test/perf/t1350_patient_probe.test.ts`) on the day-336 save found 4 such lines in 8000 ticks, all of patients who died in the same batch.
- Fix: a `PatientAdmitted` whose patient no longer exists says nothing (its death line says it); any other line whose dwarf is gone names them "a dwarf" (`announce.unknown_dwarf`), never `{dwarf}` (17, 24).
- Tests: `test/unit/ui/t1350-patient-gone.test.ts`.
