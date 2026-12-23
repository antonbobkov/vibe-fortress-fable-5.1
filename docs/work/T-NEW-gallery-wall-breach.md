# T-NEW — The script's new gallery lets a peril-4 siege's ambush into the halls behind the second line

**Source:** [T-NEW batch-1222-raid-deaths](T-NEW-batch-1222-raid-deaths.md), the trace of `three-years-p4-4` at shift 100 (run 51204158619) · **Severity:** major for the instrument (one seed-shift is 37 of the batch's 77 extra deaths) · **Size:** S–M · **Needs:** a trace with the gallery's hatch and the ambush's path · **Status:** open

## Why

On `three-years-p4-4` at shift 100 (master `25ef4c79c`, the sweep of run 51190283923) the fortress of 46 died out on days 188–189:

| Day | What |
|---|---|
| 181–182 | the script plans the marksdwarves' gallery (west side, stair at (31, 16)), joins it to the halls and closes it (`three_years_gallery` notes) |
| 182 | the squad of six trains unarmed (`three_years_squad`: six `unarmed`, marks `bow:0`, `unarmed`) |
| 183–184 | alert raised; the siege of 33 (tier 4, ram, picklock) comes; the four second-line doors lock (day 184) and stay locked, never broken |
| 185 | the ram breaks the gate's north door (slate) |
| 187 | the ram breaks a built wall at (30, 15, 33), beside the gallery's stair top |
| 188–189 | an ambush party (117442238) "sprung below" (`three_years_ambush_death`, the squad's toll "with another threat": 44 deaths) kills the squad on the hall level at (32, 15, 27), then 38 civilians fleeing there |

The second line held, so the party came another way. The likeliest: down the gallery's stair, whose hatch (`keepGalleryHatch`, placed once the gallery is `done`) was not yet built or stood open; the trace logged no hatch's state change in days 175–190. In the base (`0857754a`, run 51094114535) the same siege on the same day had its picklock open the gate and the fortress lost 11 in the whole run. T-1399's own sweep lost the same seed at shift 0 to the same siege's ram.

## What to do

1. Trace `three-years-p4-4@100:180-190` with the gallery's hatch (its id, built or not, mode) and the ambush's members' tiles each game hour, to see the way it came in.
2. If it is the stair: the script builds the hatch with the gallery (before it is joined to the halls), and keeps it locked while a hostile is on the map within reach of the gallery's room, the relief opening only with no hostile in or beside it. A script-only change (`sweep: batched`), its seed's trace before and after, and a unit test.
3. If a rule lets a party through a locked line, that is a game bug: fix it in 18 or 22.

## Decision

2026-12-22, t-batch-1222-check (the owner is away and asked for my judgment): not a reason to weaken the raids (see the batch's decision); the hole is taken to be the script's until the trace says otherwise. Left open for a test-and-fix agent.
