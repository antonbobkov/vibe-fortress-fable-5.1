# T-1530 — A fallen dwarf is carried to its bed by a carrier that never goes near it

**Source:** the check of T-1504's leftover, "rescuers walk to a wounded dwarf beside a hostile" · **Severity:** major (decide) — a rescue costs nothing and risks nobody · **Size:** M · **Needs:** nothing · **Status:** open

## Why

17 § Patients and hospitals says of `carry_patient`: "the carrier picks them up like an item and puts them in the bed". The game does not do that. The job's work tile is the bed: the carrier walks from where it is to the bed, works there for 10 ticks, and `onComplete` (`src/systems/health/producer.ts`, `case 'carry_patient'`) writes the bed's tile into the patient's `Position`. In `test/unit/defense/t1308-rescue-under-fire.test.ts` the medic takes two steps, from (45,49) to the bed at (45,47), and the dwarf lying at (45,40) in an archer's fire is in the bed.

So no rescuer walks to its death beside a hostile, as T-1504's note feared: none goes there at all. A dwarf downed in a monster's lair, or in a raid's midst, is safe in bed as soon as somebody reaches the bed. The medics who go out to bandage are held as any job is: their stand tiles lie by the patient, and one flight blocks the job `threatened`. T-1308's rule for one archer's fire has the rescuer pay for a path it does not walk.

## What to do

1. **The carry is walked.** The carrier walks to the patient's tile, or to one beside it, takes it up, and walks to the bed with it; the patient's tile is the carrier's while it is carried. Interrupted, downed or killed, the carrier lays it down where it stands, and the job is open again from there. A patient that wakes on the way gets down and walks (17).
2. **The risk of a rescue.** The patient's tile, until it is taken up, counts as the tile of a named input does (11 § Assignment step 1 and § Job steps, interruptions):
   - a dwarf that remembers a hostile beside the patient is not offered the job, as 10 § Behavior selection step 2 already says;
   - the first rescuer goes, even where a haul beside the same hostile is blocked `threatened`: a life is worth one try, a helmet is not;
   - one flight from a hostile that can come at the patient where it lies blocks the job `threatened`, until that hostile is dead or gone from there. So one dwarf runs the risk for each hostile, and not the whole fortress one after another.
   - heavy fire over the patient holds the job back as now (`RESCUE_MAX_SHOOTERS`).
3. **The player is told.** A Care line in the alert colour beside the one for heavy fire: "Care: lying by a cave crawler, and no one goes in to carry it out until it is gone."

In the code, 2 is small once 1 is there: `namedInputTiles` (`src/systems/jobs/board.ts`) gives the patient's tile for a `carry_patient` job, which `avoidsThreat` and `threatHolds` then read; `knownThreat` asks only jobs with a named input, so the first try is made.

It moves long games: rescues take longer and some fail. It wants a paired sweep, and a look at how many wounded bleed out on the way.

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Patients and hospitals; `docs/02-systems/11-jobs-and-labor.md` § Assignment step 1, § Job steps, interruptions; `docs/03-content/jobs.md` (`carry_patient`'s work tile); `docs/04-implementation/ui-screens/fortress-screen.md` (the Care list).

## Tests

- The carrier stands by the patient before the patient moves, and the two move together to the bed.
- A carrier that takes fright halfway lays the patient down where it stands; another takes it on from there.
- A patient beside a hostile that stays put: one dwarf goes in and flees, the job is blocked `threatened`, nobody else sets out; with the hostile dead it is carried to bed.
