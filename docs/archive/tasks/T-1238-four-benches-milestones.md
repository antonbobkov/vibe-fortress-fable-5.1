# T-1238 — Four Benches: the two study milestones

**Closed:** 2026-12-15, in 772f082a.

**Source:** [T-1228-four-benches-hints](T-1228-four-benches-hints.md); the Four Benches design's [spec changes](../../../reports/designs/2026-12-14-four-benches-spec-changes.html), § 6 Strings, hints and milestones · **Size:** S · **Status:** open

## Why

The design gives studies two legend milestones, and no step of its split built them: `m_study` ("The hall first worked out a craft.", on the first `StudyCompleted`) and `m_benches` ("The hall knew every workshop.", once every workshop type is known). T-1228 did the hints and the tutorial only.

## What to do

- Add the two rows to `ui-keymap-and-screens.md` § Milestones, with their `row-order.md` lines, and export them.
- `m_study` on the fortress's first `StudyCompleted`; `m_benches` when 12's `knowsWorkshop` holds for every workshop type of a fortress that studies (a fortress that knows everything from the start never earns it).

## Tests

The legend record of a studying world that finishes a study, and of one that comes to know every workshop; neither in a world that knows everything.

## Decision

- **`m_study`** is the fortress's first `StudyCompleted`, a workshop study's or a recipe study's (the design says the first `StudyCompleted`); a workshop brought by a dwarf's craft is no study done and gives none.
- **`m_benches`** is checked by the legend journal (24) on each `StudyCompleted` and `WorkshopBrought`: once 12's `knowsWorkshop` holds for every `workshop` building of the content (the magma variants go by their bases), it is awarded, dated that tick. Recipe studies left undone do not matter: the line is about workshops.
- **Neither in a fortress that knows everything:** the journal asks 12's `studying()` first, so a forged or replayed event in such a world awards nothing.
- Spec text in 24 § The legend record and 12 § Studies (Done, Brought); the event catalog lists 24 as a consumer of both events.
- The milestones show only in the legend record. Shots at 1920 × 1080, graphics then glyphs, of a record composed from a real studying world: `out/t-benches-milestones-shots/after-graphics-legend.png`, `after-glyphs-legend.png`.

## Progress

- Done: rows, export, journal, spec, tests (`test/unit/ui/t1238-study-milestones.test.ts`). Merged master 1deeb9ba; CI run 49695371633 green on 4f9f4ce8 (e2e: 64 passed). No goldens or world hashes moved: the gated worlds know everything. The three-year sweep, which studies, may gain the two milestones and print other final hashes.
