# T-1466 — The script's new gallery lets a peril-4 siege's ambush into the halls behind the second line

**Closed:** 2026-12-22, in c472c8d95.

**Source:** [T-1464](T-1464-batch-1222-raid-deaths.md), the trace of `three-years-p4-4` at shift 100 (run 51204158619) · **Severity:** major for the instrument (one seed-shift is 37 of the batch's 77 extra deaths) · **Size:** S–M · **Needs:** a trace with the gallery's hatch and the ambush's path · **Status:** done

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

## Decision

2026-12-22, t-followups-1222: **a hole in the script's gallery hatch, not a game bug; fixed in the script** (`sweep: batched`).

- **Trace on master `f5ecd92b`** (run 51244392392; `t1399_trace_probe.test.ts` with `TRACE_COLUMN=31,16`: the stair's column, every hatch and each party's tiles every game hour, and each hostile's first tile below the surface). Master now has batch 2 (siege ladders, fliers), so the seed-shift's history is not the one of run 51204158619, but it dies the same way: the same siege of 33 (day 184), 46 dead by day 190, 1 adult left. Here the hatch over the gallery's stair (31, 16) stood built from before day 180 and locked when the alert rose (day 183). At tick 219520 it opened for a thirsty marksdwarf in the room (T-1224's relief, open `GALLERY_HATCH_TICKS` after) just as the siege came (219601). Its ladder crews raised a ladder against the gallery's slate wall at (30, 15) (18 § Siege breakers, ladders: a one-course wall with the room's open air behind it is a face with a landing) and came over into the room, then down the open stair: the party's tiles read 31,16,31 at 220000, 24 at the stair's foot (31, 16, 27) by 220500. The hatch locked again at 220360, with them below it. 43 died in days 184–185, nearly all on the hall level behind the second line, whose doors stood locked and were never broken (the gate's north door broke only at 221122). No wall of the gallery was broken.
- **Fix** (`test/scenarios/three_years_army.ts`): `keepGalleryHatch` keeps the hatch locked, relief or not and whatever the alert, while a hostile the fortress can see (not stealthed) stands within `GALLERY_HATCH_REACH` (6, *unmeasured*: a ladder's foot is two tiles from the room and raising takes an hour; the script looks every 20 ticks) of the room, a level up or down (`hostileNearGallery`); an open hatch locks at once when one comes. Test: `test/unit/t898-gallery-shut.test.ts`, *T-1466* (fails without the change: the hatch stays open for the relief with a raider beside the room).
- **After** (run 51247129916, the same seed-shift to the end of the run): the hatch locked at 219750, before the ladder went up (219848), and stood locked through the siege. One raider came over by the ladder and a marksdwarf pushed the ladder down (`LadderPushed`, 219910); one soldier died at the gallery. The raiders that got in below stood in the gate's shaft and killed nobody. The fortress lives: 20 deaths from day 180 to the end (1 on day 184), 54 living at day 336, against extinction.
- **Trade-off, kept:** a thirsty or hungry marksdwarf in the gallery gets no relief while raiders are near it, and a marksdwarf below is locked out until they go. T-1224's two-day thirst can come back during a long siege beside the gallery; the halls behind the line are worth more.
- **Not done, filed:** on `25ef4c79c` (run 51204158619) the hatch never changed state in days 175–190, so it was likely not built yet: the gallery closed on day 182 and its hatch is placed only then, a day before the alert. Building the hatch before the room is joined to the halls is [T-NEW](../../work/T-1468-gallery-hatch-before-the-stair.md); no seed on today's master shows that case to trace.

## Progress

2026-12-22: done in t-followups-1222; ci.yml run 51249025546 green on 7ffa1a6c0 (e2e: 64 passed).
