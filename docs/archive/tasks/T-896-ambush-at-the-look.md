# T-896 — an ambush springs during the watch's look and walks into the halls

**Closed:** 2026-12-05, in 4042dd99.

**Source:** [T-890's work file](T-890-p4-4-seven-bedrooms.md), its paired sweep · **Size:** M · **Needs:** — · **Status:** open

## Why

T-890's one large mover, `three-years-p4-4` at shift 50 (deaths 31 → 49 over the run; its timeline parts from the base on day 117, when the stone beds begin): a raid's alert rose on day 285 (t340820). At t341380 the script began its look (the gate's and the second line's doors set open with the alert up while the watchmen take their posts, T-653). At t341500 an ambush (party 83887885) sprang on the watchmen at the gate, killed a soldier on duty there, and then went below: 24 dwarves died in the halls and on the stair by t342200, nearly all `sprung: below` (the sweep job's `three_years_ambush_death` lines). On the base timeline the same raid's look found nothing and the alert came down at t341700.

The look opens every door between the gate and the halls; an ambush that springs on the watch then has an open way down, and the script answers it only as a sprung ambush (shelter, the squad stood down) while the doors it opened for the look may still stand open.

## What to do

- Replay the seed-shift (T-890's change, run 47421921807, or its probe `test/perf/t890_bedrooms_probe.test.ts` at shift 50 with the stone beds) to t341500 and see which doors stood open when the ambush sprang and how long, and where the squad and the civilians were.
- If the look's open doors let the ambush in, have the script lock them the moment anything springs on the watch, as a player would; judge by a paired sweep. Coordinate with the six-year peril-4 death trace, which may already cover it.

## A second source: T-892's movers

From [T-892's work file](T-892-line-unlocked-with-raid-at-foot.md), its paired sweep (change 47429887792 against base 47429855813) and its six-year probe of `three-years-p4-5` at peril 4 (run 47429892292 at `49818c1a`), merged here at the merge.

With T-892 a second line locked outright under a raid stays shut to the all-clear. On the three-year sweep's movers the dwarves it holds in go without food and drink (what they need lies in front of the line), and at the script's look before the all-clear (T-653) the gate and the line open and they go up to the surface together, critical hunger and thirst first. An ambush that springs then meets a crowd:

- `three-years-p4-1` shift 50, day 263: 10 dwarves on the surface when the ambush sprang (5 in the base, whose line had opened on its grace and let them out earlier); 21 dead on days 263 and 264 against 17.
- `three-years-p4-3` shift 150, days 253 to 255: 12 dead against 7. `three-years-p4-3` shift 50, days 285 and 332: 4 more.
- `three-years-p4-5` at peril 4 (six-year probe), now alive into Year 5: an ambush on day 509 (5 dead), then 10 bled out in the halls and the level below on days 516 and 517 under a raid's alert, and its last 13 in Year 6 (days 583 to 643), wiping it out.

What that source asks:

- Trace `p4-1` shift 50 day 263 and `p4-5` days 509 and 516 with the six-year probe's trace flags (`T890_ECHO`, `T890_HOSTILES`, `T890_DUMPTICKS`, the line's doors): where the food and drink the shut-in dwarves go for lies, who is out when the ambush springs, and how the day-516 dead were wounded in the halls.
- Have the script answer as a player would: food and drink kept behind the second line for a long alert, and the look before the all-clear made with the line kept shut until the look is over; or find a rule that sends a crowd out under an alert.
- Measure with a paired sweep and the six-year probe at peril 4.

See also [T-897](../../work/T-897-ambush-in-the-halls-year-six.md), an ambush that sprang in the halls in Year 6.

## What the trace found

A third source joined this task: the peril-4 death trace of master `2292de52` (run 47419960789, `three-years-p4-3`), where wounded dwarves bled out deep in the halls the day of an ambush, about 32 over four six-year timelines. The six-year probe gained a wound trace (`T896_WOUNDS=1`: each blow a dwarf takes from a hostile and where it and its attacker stood, each admission and treatment, and every `T873_EVERY` ticks each bleeding dwarf's blood, its first aid job and where the dressings lie; and to a window's snapshot where the food and drink lie). Traced at peril 4, breakers on, on master `3fbed622` with the trace only: `p4-3` (run 47484861328), `p4-5` (47484863807), `p4-4` (47486745938).

- **The bleed-outs in the halls are mostly a rule gap: the first aid asked for a bandage out of reach.** 17's *Bandages first* took a bandage while one was to be had anywhere. The script's bandages (bought from the caravans for the squad) lie on the surface stockpile by the gate, which takes `medical` goods, and the hospital's chest keeps only its ten cloth. Under an ambush's alert the gate is locked: the wounded dwarf walked in to the hospital's bed, its `stop_bleeding` stood `blocked: missing_input` for a bandage behind the gate, and it bled out over 400 to 800 ticks a tile from the hospital's ten cloth, with medics idle beside it (`p4-3` days 193, 231, 283; `p4-5` days 154, 196, 266, 358 twice; `p4-4` day 325: 9 deaths over the three traces). On master `2292de52`'s day 374 the same: 8 bandages and 9 cloth in stock all day, none used, seven bled out. A rule doing what its sentence said but not what it meant (a bandage is only cheaper, never better), fixed in 17.
- **Not treatment capacity.** Every one of those fortresses had 4 to 23 medics (every dwarf of the script has the medicine labor) and the hospital's ten cloth.
- **Wound speed decides the rest, and is a rule working as written.** A dwarf caught by an ambush's archers and warriors takes four to ten wounds in a few ticks and bleeds 10 to 25 a health tick: dead in 150 to 250 ticks, less than a medic takes to fetch a dressing and walk to it, the more so as the dwarf flees down the shaft while it bleeds (17: a patient in danger flees first). `p4-3` days 112 and 156, and most of the dead of the shaft fights. Not changed.
- **A patient in front of the locked line is out of the medics' reach** (`p4-3` day 156: `blocked: unreachable` in the shaft). The line is the price of a shut fortress; not changed.
- **The look before the all-clear (T-653) opened the gate and the second line together.** On `p4-3` (day 192 in the base) an ambush that waited hidden by the gate through a raid's eight-day alert came in as the look opened the doors and sprang in the gatehouse and the shaft twenty ticks later (9 dead, 4 of them soldiers); in T-892's movers the dwarves shut in behind the line went up through it together at the look, critical hunger and thirst first, and an ambush the look found sprang on the crowd (`p4-1` shift 50 day 263: 10 out, 21 dead).
- **T-897's Year-6 ambush in the halls is not on today's timeline.** On `p4-4` at `3fbed622` day 566 is a raid of 24 and an ambush of 10 at the gate together: 25 dead, most of them killed outdoors at the gatehouse's west side where the squad met the raid, a few bled out in the shaft; no ambush reached the halls past the line. See T-897.

## Decisions made in the work

- **A dressing within reach of the one it is for comes first (rule, 17 § Patients and hospitals, *Bandages first*).** When no bandage to be had is within reach of the wounded (a walker on its tile reaches it, 22's connectivity) and a cloth is, the job takes the cloth; one blocked for its bandage out of reach (`missing_input`) while a cloth is within reach is made again with the cloth (`dressing_in_place`), and the reverse; with neither within reach the bandage is asked for, as before. Why: the rule meant to spend the cheaper dressing first, not to let a dwarf bleed out beside the dearer one; a medic in any game takes the cloth at hand. Reach is judged from the wounded's tile by the walker labels, as 11 judges a blocked job's inputs, not by a path search. Tested in `test/unit/health/t896-dressing-in-reach.test.ts` (fails without it: the locked-away and the blocked cases, and the hospital chest's cloth).
- **The look opens the second line only for its watchmen, and the gate only once they have passed it (script, testing-strategy.md).** While a post that a dwarf holds (no war dog) still waits on its watchman behind the line, the line stands open and the gate's doors stay locked on the alert; once every watchman has passed the line it is locked outright behind them and the gate's doors open for the look. A post held by a war dog needs nobody to pass, so a fortress whose posts all have dogs opens neither for the line. When the look finds something, the line (locked behind the watchmen) is opened and set back to lock on the alert, so it waits its grace for whoever stands in front of it, the watchmen and the squad at the gatehouse stair: set back from `locked` it would keep its lock to the all-clear (T-892). The let-in of T-835 does not run during the look (its watchmen stand in front of the line on purpose), nor does the shut-out lift of T-363 (the look's locked line is not a fortress shut out). Tested in `test/unit/t653-look-before-all-clear.test.ts` (`T-896 …`).
- **A hostile in front of the line does not lock it outright.** Tried in the first change (commit `c1aed39f`): the line locked whenever a hostile the fortress sees stood in front of it under the alert. Its six-year probe of `p4-3` shut eighteen civilians in the shaft on day 193 with the ambush that had hidden there (22 dead against the base's 9; the fortress died in Year 2 instead of Year 3). Dropped: on its grace the line lets them in and the squad hunts the ambush in the halls (T-596).
- **Food and drink behind the line for a long alert: not done.** With the line shut through the look, the shut-in dwarves come out only at the all-clear, after the watch has looked; where they go then is the fortress's ordinary life.
- **The bandages stay on the surface stockpile here.** With the rule fixed the hospital's cloth serves the wounded under an alert; keeping the dressings below, out of the ambushes' and the raids' loot (3 bandages and 7 cloth on master `2292de52`'s `p4-3` day 246, 15 bandages on day 283), is a script change of its own: filed, below.
- **No new fun feature.**

## Measurements

At `fca7d552` (the change) against `t896-base` at `4f191d17` (master with T-891).

- **Six-year probe, peril 4, breakers on** (deaths / living at each year's end):

  | Case | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Dead |
  |---|---|---|---|---|---|---|---|---|
  | `three-years-p4-1`, base | 47494053642 | 0 / 14 | 16 / 27 | 14 / 29 | 2 / 67 | 11 / 68 | 19 / 67 | 62 |
  | `three-years-p4-1`, change | 47516508493 | 0 / 14 | 3 / 39 | 11 / 50 | 0 / 80 | 1 / 80 | 10 / 75 | 25 |
  | `three-years-p4-3`, base | 47494058354 | 1 / 13 | 10 / 14 | 14 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 25 |
  | `three-years-p4-3`, change | 47516510796 | 2 / 13 | 2 / 27 | 7 / 27 | 5 / 31 | 15 / 29 | 7 / 34 | 38 |
  | `three-years-p4-5`, base | 47494062995 | 1 / 11 | 3 / 19 | 9 / 40 | 16 / 36 | 22 / 14 | 14 / 0 | 65 |
  | `three-years-p4-5`, change | 47516513020 | 3 / 9 | 2 / 16 | 10 / 24 | 40 / 0 | 0 / 0 | 0 / 0 | 55 |

  `p4-1` loses 25 dwarves over six years against 62 and ends with 75 living against 67; `p4-3`, wiped out in Year 3 in the base, lives through Year 6 with 34. `p4-5` dies in Year 4 instead of Year 6: a siege's sapper tunnel into the halls on days 398 to 402 killed 36 there (a tunnel, not an ambush or a look; the tunnels' walling is T-893's). Over the three, the sprung ambushes killed 41 against 66 (24 ambushes against 31), and no dwarf bled out waiting for a bandage out of reach but three on `p4-5`'s day 401, with the siege in the halls (against 9 over the three base traces of `3fbed622`).
- **The first change** (`c1aed39f`, with the line locked outright on a hostile in front of it; probes 47494051367, 47494055928, 47494060709): `p4-1` 23 dead, 77 living; `p4-3` wiped out in Year 2 (28 dead, the day-193 shaft); `p4-5` 29 dead, wiped out in Year 6. Its sweep was not run (the rule was dropped, above).
- **Paired sweep**: change 47516498542 against base 47494024422: **pass**. Deaths 127.5 → 125.25, **−2.25** (± 12.79 floor, −0.18 noises); living 1078.5 → 1085.5, **+7** (± 36.3 floor, +0.19 noises); deaths rose in 24 seed-shifts and fell in 22 (+0.29 noises); 53 of 80 timelines moved (every one at perils 2 and 4). By peril: peril 4 deaths 87.5 → 81.25, living 189.75 → 198.25; peril 2 deaths 39 → 43, living 400.25 → 398.75. Nothing at 1.5 noises. The sweep verdict passes (pooled living 1085.5, deaths 125.25, no bound exceeded).
- **Defence**, 8 seeds (run 47516501381, its `defence-verdict` job): pass, 7.13 of 8 raids turned back and 6.63 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47516503785): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13; no bound exceeded.
- **CI** (run 47516506268 at `fca7d552`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; `test/unit/health/` (with the new test, which fails without the fix: two of its five cases, and the chest's), `t653-look-before-all-clear` (the T-896 cases fail without the script change), the script's door and alert tests (t363, t461, t518, t575, t601, t835, t844, t855, t884, t889, t890, t891), t135, the medic tests of `dwarves/` and `runecraft/`, the `he_bandage`, `hospital_run` and `pp_hospital` scenarios, docs-links-check, world-hash-script, t176-seed-hashes, the golden world hashes.

## Follow-ups

- [T-901 — The three-year script keeps its bandages on the surface stockpile by the gate](../../work/T-901-medical-goods-below.md).
