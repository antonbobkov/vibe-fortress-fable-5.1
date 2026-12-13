# T-1156 — A training job holds its worker's wants for two days

**Source:** [T-1151](../archive/tasks/T-1151-sweep-soldiers-frozen-on-duty.md): master `e17ffb14`'s sweep (run 49019148827), `three-years-p4-5` at shift 150 · **Size:** S · **Needs:** — · **Status:** open

## Why

Gunnar Copperhammer worked one `train_animal` job (17814) on one tile from tick 289166 to the two-day check at 291600 (`dwarf.frozen-2d (work/Train animal)`), with hunger 61, thirst 78 and rest 86: every want past its threshold, none critical. A want crossing does not interrupt a job (10 § Behavior selection), and the job did not end in two days, though `TRAIN_TICKS` is 400 (08 § Training). Since T-1128 slowed the needs a dwarf can work on to critical rest 45 to 60 hours awake. The hold mark of T-1151 covers duty and shelter, not work.

## What to do

Trace the seed (`THREE_YEARS_WATCH=50332832`) to see why the job lasted two days: a slow worker, a retry that keeps the job, or a walk after the animal. If the job is meant to be that long, decide whether a want past its hold mark should end it at a step boundary (11 § Job steps), with a unit test.

## Progress (branch t-sim-1155-1156)

- Traced on `e17ffb14` (measure runs 49075613707 and 49077063886, branches `probe-t1156-train` and `probe-t1156-train2`, watching the dog too): job 17814 was the training of dog 83887693, a mountainhome caravan's merchandise (`trader:mountainhome`), caged in item 117442302 with no tile. The scripted player ordered it trained the day the caravan came (tick 286820): `tameList` listed the merchant's dog and `TrainAnimal` took it. The job's work finished and `canComplete` waited for a dog that never came: three trainers in turn (50332814, 150995300, Gunnar 50332832) stood at the kennel until a need turned critical, Gunnar from 289166 to his critical rest at 291701. The job ended only when the caravan left with the dog (`target_gone`, 293175).
- Fix (rule change, 08 § Training and taming, 11 § Job steps and § Blocked jobs): `tameList` lists the fortress's own tame animals only; `TrainAnimal` refuses a caravan's or a caged animal (`not_tame`); an order whose animal was sold is dropped and its job cancelled. A finished animal job (`train_animal`, `milk_animal`, `shear_animal`, `slaughter`) waits `ANIMAL_WAIT_TICKS` (100) for its animal, then is given back with its work kept, blocked `animal_away`, and opens again only once the animal can walk to the workshop. The scripted player trains a bought dog only once it is out of its cage.
- Decision: no hourly backstop for a want past its hold mark at work. With the animal jobs bounded no job holds a worker at its work tile for long, and a want crossing still does not interrupt a job (10 § Behavior selection), which keeps T-1128's long stretches of work.
- Test `test/unit/animals/t1156-animal-cannot-come.test.ts` (3 tests, all fail without the fix).
