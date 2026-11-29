# T-816 — The sweep's player answers the builder's whims

**Closed:** 2026-11-28, in 557e145e, 58433af4, 700c276e, 40272be8.

**Source:** T-813 ([work file](T-813-builder-whims-without-deaths.md), § What was found and § Decision) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-813 found why the builder's whims (T-806) cost deaths in the sweep. They cost 17.75 deaths and 38.5 living a sweep over eight shifts. The sweep's player (`test/scenarios/three_years_making_do.ts`) works for two of the Thane's whims: fine meals (the kitchen's order raised to 25 and moved first) and something strong (a distilling ahead of the brew, the still's order raised to 20, the deepfire set aside). It answers none of the builder's rows. Once the Thane wishes for a statue or a grander hall, the player stops cooking and distilling for him. The fortress is pleased half as often (25% of seasons against 49%), drinks water more often, and ends 1.2 mood lower with fewer immigrants. A player who answered the statue as the script answers the fine meals would not pay that. The sweep cannot measure the rows fairly until its player answers them too.

## What to do

Decisions taken here:

- **The script answers the builder's rows it can make**, as it answers fine meals: while a whim stands and is not met, one order or designation for it, removed when the whim passes.
  - `whim_statue_hall`: a statue ordered at the mason's (or the craftsdwarf's) workshop and placed in the hearth hall once made.
  - `whim_fine_furniture`: a table and a chair ordered at the carpenter's until one of each is fine or better, then placed in the dining hall.
  - `whim_engraved_room`: the Thane's bedroom's smoothed tiles designated for engraving.
  - `whim_hall_tier`: what the room inspector says raises the hall (smoothing first, then engraving), designated in the hall.
  - `whim_superior`: no answer. The script's crafters make what they make.
- **A statue or a piece of furniture placed for the Thane stays**, as the lantern does (`whim_lantern`), so a later whim of the same row is met as it is drawn.
- **Measure in two steps.** First the script alone on master: it changes nothing while no builder's row is drawn, so its sweep must equal master's, seed for seed. Then the rows from T-813's `cda2cbc5` (the rows and the no-repeat rule, without the kept drink) on top, paired with master and the script over eight shifts (`-f shifts=0,50,100,150,200,250,300,350`). Adopt the rows if paired deaths are within 8 and the defence seeds pass, with the spec edits that T-806 lists.
- The kept drink stays out: "The Thane's deepfire is drunk" is a keep (`fun-features.md`).

Decided while building it:

- **The answers live in `test/scenarios/three_years_builder_whims.ts`**, called from `answerTheThane` at every look. Each reads the standing whim's id and the fortress as it is, and sends no command while no builder's row stands, so master (which has none of these rows) plays as before.
- **The statue** goes in a corner of the hearth hall (statues block a walk). The mason's `make_statue` is a single order, first in its list, while no statue is in stock.
- **The fine table and chair.** A build takes whichever table it finds, so while the placed piece waits for its builder the poorer free tables (or chairs) are forbidden, and given back once it is built, gone, or the whim passes. The pieces go on free tiles of the dining hall clear of the lantern corners. The carpenter makes one at a time (`make_table_wood`, `make_chair_wood`, single orders first) until one of fine quality or better is free.
- **The engraved bedroom** is the Thane's own bedroom (14's `bedroomOf`), its smoothed floors and border walls designated.
- **The grander hall** is answered in the room inspector's order of work: rough stone smoothed and smoothed tiles engraved (the hall's day-224 engraving designated early), and once none is left to work (the hall cannot grow), a statue in a free corner, up to the four corners.
- **The whim's designations go a step ahead of routine work** (priority 4, as the dining hall's last digs), and the ones already standing on those tiles are raised to it.
- The engraving helper of the halls (day 224) moved into `three_years_fortress.ts` (`designateEngraveTiles`) unchanged, so both use one rule.
- The restored tests were renamed `t816-builder-whims.test.ts` and `ui/t816-whim-lines.test.ts`. `fun-features.md` lost a stale duplicate of the deepfire row, and the keep's removal note no longer names the deleted branch.

## Measured

Eight shifts (0 to 350), twenty seeds, one run of 160 jobs each. The base is master `6978d449` (the T-815 merge); (a) is the script alone (`557e145e`), (b) the script with the rows (`58433af4`). Deaths and living are summed over the seeds and averaged over the shifts.

| Code | Run | Living at year 3 | Dwarf deaths | Whims met | Mood |
|---|---|---|---|---|---|
| master `6978d449` | 46153178194 | 1112.12 | 126.00 | 51% (732 of 1437) | 61.38 |
| (a) the script | 46153180738 | 1112.12 | 126.00 | 51% (732 of 1437) | 61.38 |
| (b) the script and the rows | 46153381069 | 1116.12 | 133.88 | 63% (849 of 1358) | 61.74 |

- **(a) equals master seed for seed**: 0 of 160 runs moved in deaths or living.
- **(b) against (a)**, paired by seed and shift: deaths +0.39 a run (SD 6.64, t 0.75; 101 of 160 moved), +7.88 a sweep; living +0.20 a run (SD 14.72), +4.0 a sweep. The pair's noise on a sweep is about ±10.5 (one standard error). By shift the deaths move −18, +13, +50, +1, −11, −57, +21, +64: the timelines parting, not one direction.
- The Thane is pleased more often than on master (63% of seasons against 51%), and drew the builder's rows evenly (statue 291, fine table and chair 237, grander hall 187, superior 135, engraved bedroom 123, against spirits 257 and fine meals 239).
- Shifts 0 to 150 alone, as the sweep verdict pools them: (b) 1108.5 living and 132.5 deaths, on the verdict's bound (≤ 132.5); master 1115 and 121.
- The defence seeds pass (run 46153383525): 5.75 of 8 raids turned back, a soldier killed in 5.63 of 8, 3.73 dwarf deaths a seed.
- **`npm run sweep:compare -- 46153180738 46153381069`** (T-819): verdict **trace**. Deaths +7.88 (± 10.5, 0.75 noises), living +4 (± 23.3); deaths rose in 59 seed-shifts and fell in 42, 1.69 noises, so the movers were traced before adopting.

### The trace

The four largest rises and the one steady signal (peril 0: +0.88 ± 0.4, every rise on one seed) were replayed locally on both sides with T-813's probe (`test/perf/t813_whim_trace_probe.test.ts`; each seed's death, what the dwarf was doing when first wounded, and by whom). Every replay matched its sweep figures.

| Seed, shift | Deaths (a → b) | Play parts | What killed the extra dwarves |
|---|---|---|---|
| `p4-2` 350 | 4 → 41 | day 58 (spirits against fine table and chair) | lone creatures from day 267 (one killed 14 soldiers on duty on days 267 to 279), an ambush on day 318 |
| `p4-3` 100 | 12 → 35 | day 86 (fine meals against a grander hall) | an ambush on day 181 (9, fleeing and on duty), a raid on day 306 (20, fleeing, drinking, on duty) |
| `p4-5` 350 | 7 → 23 | day 58 (fine meals against a grander hall) | an ambush on day 182 (8) and a raid on day 186 (9) |
| `p0-6` 50, 200 | 0 → 2, 0 → 2 | day 30 (the first draw) | a giant cave spider on the cavern level (z 21), killing soldiers sent on duty against it |

- **No victim was doing anything for the Thane**: none was engraving, smoothing, building or hauling a statue or a table. They were fleeing, on duty, or eating, drinking or sleeping, as master's victims are (T-813).
- **The timelines part at the first draw that differs**, one look of the script after it (days 30 to 86): the new rows and the no-repeat rule change which whim is drawn, so every later roll falls differently. The deaths come months later, in fights whose outcomes differ. On other seed-shifts it falls the other way: `p4-1` 250 lost 44 fewer, `p2-5` 250 22 fewer, `p4-2` 150 18 fewer.
- **The rows bring no extra threats**: raids are unchanged (−0.03 a run, t −0.44), and so are immigrants (+0.58, t 0.59) and year-3 wealth (−294, t −0.19). Statues and fine furniture do not raise the fortress's wealth enough to draw more.
- **`p0-6`**: on both sides the dwarves found between z 19 and z 23 are the same kind (miners digging the drifts, crafters, depot haulers, about 280 looks of three years each). No whim work goes down there. Which drift a miner digs when the spider comes up follows the timeline; on (a) the squad met it on one shift of eight, on (b) on five.
- No script choice carries the excess, so nothing in the script is changed and the sweep is not run again.

## Decision

**Adopted.** The paired deaths are within 8 (+7.88, 0.75 noises), the rise count's 1.69 noises was traced to timelines parting (§ The trace), and the defence seeds pass, so the five builder's rows, the `tier` and `engraved` kinds and the no-repeat rule are in the game, with T-806's spec text from `cda2cbc5`. With a player who answers them, the rows cost no lives that the timelines' parting does not explain, and the Thane is met more often. The kept drink stays out ("The Thane's deepfire is drunk" is a keep). Branch `t806-t807-wip` is deleted.

## Done

- [x] The script answers the four rows, with a unit test for each answer (`test/unit/t816-sweep-builder-whims.test.ts`).
- [x] The script's sweep on master equals master's (run 46153180738 against 46153178194).
- [x] The rows measured over eight shifts with the script, and adopted (§ Measured, § Decision).
