# T-844 — The three-year script's gate swap stalls on an unclaimed deconstruct job

**Closed:** 2026-12-01, in 22ac05f7, e476a909, 9469115f.

**Source:** T-823 (the picklock), its branch probes · **Size:** S · **Needs:** — · **Status:** open

## Why

T-822's script swaps the gate's stone doors for metal ones (`keepMetalGate` in `test/scenarios/three_years_fortress.ts`): while the alert is Calm and no threat is on the map, it takes one gate door down (`DeconstructBuilding`) and puts it up again of metal. On the T-823 probe of `three-years-p4-6` at shift 100 the north door was marked on day 77, and its `deconstruct:<id>` job stayed `open` (not blocked, never claimed) for the rest of the run, so the door stood of slate and a picklock picked it on day 144. The south door's job, ordered on day 62, was done within two days. Master's own sweep shows the same family of faults: `three-years-p4-4` at shift 50 fails the `gate doors built` witness on master `a703e13a` (run 46248296212).

Two more faults of the same swap, found and fixed on T-823's branch and then left out of it (they moved timelines that met no picklock): the second gate door of a swap is cancelled and put up of stone, because the planned metal door claims the one metal door in stock and the check reads "no metal door to hand" (`gateDoorMaterial` counts available doors only); and the order is for iron only, though a fortress may have steel, bronze or copper bars and no iron (`three-years-p2-5`, shift 100: five steel bars, no iron). Keeping the planned metal door leaves the gate open on that side for the days it takes to hang, which cost dwarves on T-823's sweep (b3512877, run 46286870626) at peril 4's raids; a fix should keep the old door until its replacement is ready to hang, or swap only well clear of the next raid.

## What to do

- Find why the north gate door's deconstruct job is never claimed (its work tile, the labor its slate needs, the watch post or a war dog on the tile outside it), journalling the gate doors and their `deconstruct:<id>` jobs once a day, as T-823's commit b3512877 did (`three_years_gate`: `down: ["-", "open:null"]`).
- Answer these in the script as a player would (or in 14, if the job cannot be taken from where it stands), and check `three-years-p4-6` shift 100 and `three-years-p4-4` shift 50.

## Trace (2026-12-01)

The gate's journal (`test/scenarios/three_years_gate_journal.ts`, with `THREE_YEARS_GATE_JOURNAL=1`): each gate door, its state, material, break work and its `build:` and `deconstruct:` jobs, a line whenever one changes; and once a day while a gate door's job has stood open over a day, the workers with its labor, how many are idle, sheltered from it, kept off by a remembered threat or with no stand tile they reach. It reads and writes nothing, so a journalled run is the sweep's timeline. Runs of `three_years_seeds` through measure.yml's perf suite, one seed-shift each:

| Run | Code | Seed-shift | What the journal shows |
|---|---|---|---|
| 46606718825 | `a703e13a` (T-822, master's failing sweep) | `p4-4` shift 50 | The north door's `deconstruct` job open from day 154 to day 177 at priority 5, with 13 to 19 masons able to take it (9 to 13 idle at the daily look), and taken on day 177. Its iron door then stood `constructing`, open at priority 5 beside idle smiths, until the siege of day 184; on day 191 its job was blocked `missing_input` (the iron door at the site was gone) and stayed so to the end: the fallback that puts a door up of any door read `planned` only. **Witness fails.** |
| 46606729328 | `a703e13a` | `p4-6` shift 100 | The south door's job open 16 days, the north door's 12. |
| 46606832812 | `438ecc79` (T-833's failing sweep) | `p4-6` shift 0 | The south door's job open from day 161 to day 332, 171 days, beside 2 to 16 able masons; taken on day 332 under a raid's alert, its iron door not hung by the end. **Witness fails** (T-846). |
| 46606522759 | `ecf0c4b7` (this base) | `p4-6` shift 0 | The south door's job open from day 141 beside 8 masons, all idle at the daily looks; taken on day 186 as a siege's alert rose, so the gate stood open on that side when the siege of 27 came on day 187: 16 dead on days 187 to 189, and the fortress was extinct by the end. |
| 46606498392 | `ecf0c4b7` | `p4-6` shift 100 | The south door's job open from day 145 to day 270, 125 days. |
| 46606510835 | `ecf0c4b7` | `p4-4` shift 50 | 10 and 17 days. |

**The cause** is the job's priority, not its work tile, the labor of its slate, the watch post or a war dog: every look found its stand tiles reachable and masons free to take it whenever the alert was Calm. A building's `deconstruct` job takes the building's priority, and the gate doors were placed at `BUILD` (5), routine work. A job does not age (11 § Assignment): with the food labors a step ahead and work always open, a routine job of one labor among many waits for weeks. The script raises a workshop's or a building's `build` job that waits (`raiseWaitingWork`), but not a `deconstruct`. The iron door put up after it, at `BUILD` too, waited the same way (2 to 20 days in these runs, some of them under alerts).

## Decisions made in the work

- **The gate's jobs come first.** The job that takes a gate door down is raised to `KIT_FIRST` (3) as soon as it is open, and a gate door placed again once both doors have stood (swapped for iron, or broken) is placed at `KIT_FIRST`: until it hangs the gate is open on that side, and a player who has opened it raises the work. The first two gate doors keep `BUILD`. Not taken: adding `deconstruct` to the jobs `raiseWaitingWork` raises, which would move every other deconstruction and still leave the gate open for five days before the first raise.
- **A gate door whose iron door was delivered and lost** (`constructing`, its job blocked `missing_input`) is put up of any door, as one still `planned` was: the iron door at the site went with a siege on `a703e13a`'s `p4-4` shift 50.
- **The order for iron only** (T-823's third fault, a fortress with other bars and no iron) is left: it was not met in these runs, and T-835's army forges iron from the first squad's steel on.
- **The deconstruct order is not cancelled when an alert rises.** The game has no command to unmark a deconstruction (a cancelled job is made again); with the job at `KIT_FIRST` it is taken within a day of the order, which is given only while the alert is Calm with no threat on the map.

## Measurements (the change at `e476a909`, on `ecf0c4b7`)

- **The three seed-shifts again** (runs 46622224346, 46622236826, 46622249637): each gate door's job is taken within a day or two of its order, and its iron door hangs the same or the next day; both doors are iron within 3 to 8 days of the order (the base: 32 and 133 days, and on `p4-6` shift 0 not before the siege). `p4-6` shift 0: extinct → 34 living (20 deaths); `p4-6` shift 100: 25 → 23 living (19 deaths both); `p4-4` shift 50: 32 → 38 living (31 → 30 deaths).
- **Paired sweep** against the base sweep at `ecf0c4b7` (run 46592562973, whose verdict job was cancelled; compared with `npm run sweep:compare`): run 46622185172, **pass**: deaths −12.25 (± 12.75, −0.96 noises), living +21.25 (± 24.65, +0.86 noises), deaths up in 22 seed-shifts and down in 22, 51 of 80 timelines moved (peril 0: 0 of 28, peril 2: 27 of 28, peril 4: 24 of 24; peril 2 swaps its gate once the army forms). Nothing at 1.5 noises. Pooled 189.25 deaths and 1,035.5 living, against the reference's 201.5 and 1,014.5: the drift verdict passes. Largest movers: `p2-3` shift 0 (−24 deaths), `p2-5` shift 100 (−23), `p4-3` shift 150 (−17, extinct → 31 living), `p4-4` shift 150 (+15), `p4-3` shift 0 (+13, 21 living → extinct). `p2-3` fails its invariants at shift 150 (both sweeps; the base at shift 0 too), as on master.
- **Defence check** (run 46622321630): pass, 6.38 of 8 raids turned back, 25.0 living a seed (T-835's figures).
- **Instrument** (run 46622197343, shift 0's job rerun after its runner was lost): pass, pooled median 13, sum of the living 154.75.
- **CI** (run 46622211110): unit, checks and e2e pass.
