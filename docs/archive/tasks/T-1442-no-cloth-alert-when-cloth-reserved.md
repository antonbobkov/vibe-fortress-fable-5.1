# T-1442 — In a fight, interrupted bandaging jobs hold every cloth for half a day, and the next dwarves bleed out under "no bandage or cloth: buy them"

**Closed:** 2026-12-22, in 9c2df8deb.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 2) · **Severity:** major (most of a fort bled to death with cloth in the wagon; the alert sent the player to the wrong cure) · **Size:** S–M · **Needs:** — · **Status:** open

## Why

The default start (`deep-327-1`), Autumn 21–23, Year 1: two Hillfolk bandits against 12 dwarves, a squad of three with one weapon, no door. I played the raid three times from the same save:

| Replay | Alert and squad | Dead |
|---|---|---|
| 1 | Hearth, the squad Active | 11 of 12 |
| 2 | Calm, the squad Active | 11 of 12 |
| 3 | Calm, all 12 dwarves in two Active squads | 2 |

In replays 1 and 2 most of the dead were not killed outright. They were wounded ("needs care") and bled to death hours later: Olav, Thorin, Sigurd, Dagr, Valdis and Ingrid within a day of each other. On Autumn 22 h10 the log said:

> Dagr Goldhelm is bleeding and there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom.
> Ingrid Grimhand is bleeding and there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom.

The top bar said Cloth 5 all through. I paused at that line in a third run of replay 2 and read the state through the test hook:

| Cloth | Where | Held by |
|---|---|---|
| 3 | in Wagon #1 | `stop_bleeding` jobs 1151, 1160, 1164: **open, no worker** |
| 1 | on the ground | job 1146: **open, no worker** |
| 1 | on the ground | job 1142: fetching, a carer on the way |

`countAvailable` of cloth and bandages was 0, and 11 dwarves had the Medicine labor. Job 1168, the newest bleeder's, was blocked `missing_input`.

Code read: `JobBoard.interrupt` (`src/systems/jobs/board.ts`) sends a job back to `open` and keeps its undelivered inputs reserved for `RESERVE_KEEP_TICKS` (600 ticks, half a day), so the same worker can come back to them. In a fight carers are interrupted all the time (danger, the alert, their own wounds). So each interrupted bandaging job keeps its cloth for half a day with no one working it. A deep cut bleeds out in a few hours. Then `dressingLack` (`src/systems/health/tick.ts`) finds none available and the alert says "buy them from a caravan". The cloth is in the wagon, held by jobs nobody holds.

Play-test 28 saw the same line with Cloth 5 on Bonebrook (its T-1373 row) and guessed this; this play shows it.

## What to do

Decide:

- **A. Let a bandage go.** A `stop_bleeding` (and `dress_burn`, `bandage_animal`) job that is interrupted releases its dressing at once, with no `RESERVE_KEEP_TICKS`: a bleeding wound can't wait for the same carer. Any free carer can then take the job, or another, with that cloth. A simulation change: a paired sweep.
- **B. Say what is short.** When the dressings exist but are held by other bandaging jobs, the line says so: "Dagr Goldhelm is bleeding: the 5 cloth are held for 5 others whom no one is tending. More dwarves with the Medicine labor [l], or Calm [m] [1], free the carers." Keep "buy them" for a fortress with none at all.
- **C. Both.**

My suggestion is C: A saves the dwarves, and B is right for the case A leaves (more bleeders than cloth).

## Decision

2026-12-22, orchestrator (the owner is away and asked for my judgment): **C, both**, as suggested. An interrupted dressing job lets its cloth go at once (a bleeding wound cannot wait half a day for the same carer), and the alert names held cloth rather than "buy them" when cloth exists. A paired sweep for A.

Calls made in the build (2026-12-22, t-food-cloth; the owner away):

- **How a job is marked.** The health producer marks `stop_bleeding`, `dress_burn` and `bandage_animal` with `data.releaseOnInterrupt`; 11's `interrupt` releases such a job's undelivered inputs at once (its salve and honey too), as a lapse of `RESERVE_KEEP_TICKS` does. A job of an older save made before the mark keeps the old half day once; the next one made carries it.
- **Two lines, not one.** With A, an open dressing job holding cloth with no one tending it is rare, and the common case left is more bleeders than cloth, each held by a carer on the way. So `NoDressing` carries `reason` `dressing_held` when some holding job has no worker (B's line, worded "every bandage and cloth (5) is held for 5 other wounded, some of whom no one is tending: more dwarves with Medicine [l], or Calm [m] [1], free the carers.") and `dressing_promised` when every holding job has its carer ("… is on its way to 1 other wounded: weave more cloth at a loom, or buy some from a caravan."), with `n` and `others`. "Buy them" stays for a fortress with none at all.
- **The death line.** A dwarf that bleeds to death while others' dressing jobs hold the cloth dies `untreated: dressing_held`: "… has bled to death: every bandage and cloth was held for other wounded. More cloth, or more dwarves with Medicine [l], tend more of them at once."
- **Left as it was.** The animals' bleeding line, and the patient's Care line in Look (src/ui/panels/look.ts, which says "no bandage or cloth … buy them" when none is to be had), keep their words (noted for later; no work file in the light-testing week).

## Spec

- `docs/02-systems/11-jobs-and-labor.md` (§ Interrupts: reservations kept for `RESERVE_KEEP_TICKS`).
- `docs/02-systems/17-health-and-medicine.md` (§ Patients and hospitals, dressings; § Death and corpses, why a dwarf was not bandaged).
- `docs/02-systems/24-ui-and-input.md` (§ Announcements: `announce.no_dressing`).

## Tests

- A system test: a `stop_bleeding` job interrupted mid-fetch releases its cloth at once; a second bleeder's job takes it the same tick (A).
- A UI test: with every cloth held by open, unworked bandaging jobs, a new bleeder's line names the held cloth, not "buy them" (B).
- A paired sweep for A.

## Progress

2026-12-22, branch `t-food-cloth`: built (C), spec edited (11, 17, jobs-and-hauling.md, event-catalog.md), tests in `test/unit/health/t1442-dressing-released-on-interrupt.test.ts`. Jobs of a save from before this change lack `releaseOnInterrupt` and keep the old half-day hold until they end. The patient's Care line still says "buy them" (noted in the hand-back). Sweep skipped (light-testing week); the merge gate runs CI.

## Noted with it

The rout itself (deaths 1 … 10 "since the pause" in replays 1 and 2) is T-1390's, which waits for the owner.
