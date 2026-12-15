# T-1238 — Four Benches: the two study milestones

**Source:** [T-1228-four-benches-hints](../archive/tasks/T-1228-four-benches-hints.md); the Four Benches design's [spec changes](../../reports/designs/2026-12-14-four-benches-spec-changes.html), § 6 Strings, hints and milestones · **Size:** S · **Status:** open

## Why

The design gives studies two legend milestones, and no step of its split built them: `m_study` ("The hall first worked out a craft.", on the first `StudyCompleted`) and `m_benches` ("The hall knew every workshop.", once every workshop type is known). T-1228 did the hints and the tutorial only.

## What to do

- Add the two rows to `ui-keymap-and-screens.md` § Milestones, with their `row-order.md` lines, and export them.
- `m_study` on the fortress's first `StudyCompleted`; `m_benches` when 12's `knowsWorkshop` holds for every workshop type of a fortress that studies (a fortress that knows everything from the start never earns it).

## Tests

The legend record of a studying world that finishes a study, and of one that comes to know every workshop; neither in a world that knows everything.
