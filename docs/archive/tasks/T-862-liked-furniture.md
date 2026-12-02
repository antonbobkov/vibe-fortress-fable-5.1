# T-862 — A dwarf glad of its liked material in its own room

**Closed:** 2026-12-02, in fdd5d74e, da46a845.

**Source:** [T-848](T-848-dwarf-likes.md) · **Size:** S · **Needs:** T-848 · **Status:** open

## Why

T-848 gave dwarves likes (15 § Likes): one or two materials or item types, which today only make a dwarf glad of a masterwork or a relic of that kind. A cheap, natural second use: a dwarf who likes oak and sleeps in a bedroom with an oak bed or cabinet, or sits at an oak table, is a little glad of it. It gives likes a reason to matter in ordinary play, where masterworks are rare, and a reason for the player to read the `Likes` line.

## What to do

- A small positive thought (+1 or +2, a day, cap 1) when a dwarf sleeps in its own bedroom that holds furniture of a liked material or kind (`Slept` with `ownBed`), or eats at a table of one; in 15's thought style, its text naming the material ("Slept beside my oak cabinet.").
- No new need and no effect on work choice; read the room's furniture from 14 as the room-tier rules already do.
- Measure with a paired sweep and the instrument: every timeline with a bedroom moves through mood.

## Decisions made in the work

- **Two thoughts, not one**: `slept_near_liked` ("Slept near my granite cabinet. Just what I like.", +2, 24 h, linear, cap 1) and `ate_at_liked_table` ("Ate at the oak table. Just what I like.", +1, 24 h, linear, cap 1), both in the `room` group, so an ascetic halves them as it halves the other room thoughts. Neither is announced.
- **Why these values**: they sit with the small comforts of the room rows (`slept_in_modest_room` +1, `ate_in_decent_hall` +2, `drank_from_a_mug` and `ate_by_candlelight` +1), below `glad_of_masterwork` (+3, 72 h). A dwarf who sleeps and eats among what it likes holds +3 at most, refreshed daily, which is less than one step of its bedroom's tier: a reason to read the `Likes` line and build in oak for the dwarf who likes oak, not a lever on mood. The bedroom's is the larger because the room is the dwarf's own; the table is shared and eaten at several times a day, so +1 with a cap of 1 keeps it from stacking.
- **What counts in the bedroom**: the room's furniture as 14's room score reads it: every built building with a footprint tile in the bedroom, judged by its linked item's type and material (by its own material, named by its building type, when it has no item), and the items a piece holds (a mug on a table, a weapon on a rack, a statue's item). The first piece by building id names the thought. The bed itself counts, so a dwarf who likes oak in an oak bed is glad of it.
- **When**: `Slept` with `ownBed` (a bed in the dwarf's own bedroom) and not on the floor; the bedroom is read then (`buildings.bedroomOf`).
- **The table**: only an `eat_at` building 8-adjacent to the chair's footprint on its level, the first liked one by id; the chair itself is not the table and gives nothing (the work file's "a table of one"; a liked chair is left out so the text "Ate at the …" always names a table). The mugs a table holds are not read here: `drank_from_a_mug` already covers them.
- **`MealEaten` carries `seat`**, the chair, for a meal at a table, so 15 reads the table beside the very seat used rather than the eater's position after the meal (10 § Events emitted, the event catalog).
- **No new state, no new draw**: both are given from existing events; nothing is saved and no stream is read. They move a timeline only through mood (a dwarf with a liked piece in its room is a little happier).

## Measurement

On `da46a845`, against the base sweep 46659523366 (`5fddca1c`; T-859 and T-848 between them moved 1 of 80 timelines):

- **Paired sweep** (run 46789378352): **pass**. 55 of 80 timelines moved; deaths 203 → 187, **−16** (± 8.68, −1.84 noises), living 989.75 → 1021.25, **+31.5** (± 14.73, +2.14 noises); deaths rose in 13 seed-shifts and fell in 20 (−1.22 noises). Nothing at 1.5 noises or over on the cost side, so no trace is needed. Peril 0 moves 17 timelines and no death. The largest movers fell (p2-7 shift 50 −15, p4-6 shift 0 −14, p4-3 shift 50 −12) as often as they rose (p4-6 shift 50 +10, p4-4 shift 0 +10): a little more mood moves the timelines, and the pooled figure leans the good way.
- One sweep job, `three-years-p2-4` shift 50, failed the T-156 witness `gate doors built`; its row was written and is in the pairing. That witness is the one T-844 and T-846 fixed on master after this branch's base (`404d6228`: the stalled gate swap, and doors breakers broke late in Year 3); this branch parts the p2-4 timeline onto it. The base sweep had a failed job of its own (p4-5 shift 50, T-861).
- **Instrument** (run 46789382542): **pass** (verdict run locally over the run's eight shift samples while its verdict job waited in the queue): median 13, worst 9.75, second-worst 10.75, living 154.63 (reference 151.88), wildlife-free 9.63; nothing extinct or starved.
- **defence_seeds** (run 46789386238): **pass** (verdict run locally over its 64 rows): raids turned back 7.00 of 8, a soldier killed 6.38 of 8.
- **CI** (run 46789389816): success; e2e 47 passed.
