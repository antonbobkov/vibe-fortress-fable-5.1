# T-1530 — A fallen dwarf is carried to its bed by a carrier that never goes near it

**Closed:** 2026-12-23, in 130250c17, 2fb60048e.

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

## Result

- **Built as above.** The bed's tile counts for the risk rule as the patient's does, and a carrier must reach both. A critical need waits until the patient is in its bed. A carry of an older save is made again and walked.
- **One addition, a bandage on the way.** A dwarf carried out of the fire bled out on the long walk, where before it was in its bed at once. Its carrier now lays it down for its bandage once no tile within `LAY_DOWN_CLEAR_TILES` (8) is under fire. Laid down at the very edge of the fire, it was shot at again when the archers stepped up.
- **Fall to bed** (two fallen dwarves a map, four maps, four helpers by the beds, median ticks, before → after): not waiting for a bandage, 10 tiles off 228 → 232, 25 tiles 259 → 410, 40 tiles 259 → 613; bandaged first, 234 → 238, 437 → 440, 640 → 644 (the one free carrier was already at its side).
- **Paired sweep** (run 51513332245 against 51495459721, 80 seed-shifts): pass. Deaths −7 (± 11.77), living +23 (± 33.39). Over all runs bled out 252 → 221, killed 194 → 195, infection 2 → 7, starvation 1 → 0.
- **Two fortresses were lost that the base kept**: `p4-4` at shift 50 (a raid of 19 on day 154) and `p4-6` at shift 0 (six dwarves, day 131). Traced with the walked carry and with the old one behind a switch: **other dice, not the carry.** In neither fall was anybody carrying or being fetched, and no defender was away for it.
  - `p4-4`: the raid walked down the open stair of the script's gallery, (31, 16), into the dining hall, past gate and inner doors that were all locked, with either carry. Why no hatch shut that stair was not looked into (T-1514 is the same way in).
  - `p4-6`: an ambush sprang inside the halls on six dwarves. The base had four living that day and lost two of them to an ambush that same day.
  - The party's coming moved by 0 to 350 ticks, 8 variants, fortresses lost with the walked carry against the old one: `p4-4` from the fortress that was lost 6 against 8, from the base's own fortress 0 against 0; `p4-6` 1 against 1. In 12 of the last 16 pairs the two logs are the same line for line, few being carried at all, so these say little of how a carry fares in a fight. No carrier died with a patient in its arms in any of them.
  - Runs 51524665422 to 51524734092 (the first round), 51527768151 to 51527907115 (the variants), 51533382954 (the way in).
- **Found by the trace and fixed:** under a `hearth` alert a carrier with a critical need put its patient down and went to eat or drink. It now brings the patient to its bed first there too (10 § Behavior selection, step 4), with a test.
- **What else moves a creature.** Walked: a corpse to its grave (an item, hauled); animals and dwarves, drunk or tired, on their own feet. Appears: a tamed animal beside the kennel, though nobody brings its cage there; a stolen animal, off the map in its thief's arms, on the thief's tile when it dies. A lingerer appears at its haunt, as a spirit may. Nothing carries a child, a drunk or a sleeper.
