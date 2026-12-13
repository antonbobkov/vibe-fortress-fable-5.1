# T-1156 — A training job holds its worker's wants for two days

**Source:** [T-1151](../archive/tasks/T-1151-sweep-soldiers-frozen-on-duty.md): master `e17ffb14`'s sweep (run 49019148827), `three-years-p4-5` at shift 150 · **Size:** S · **Needs:** — · **Status:** open

## Why

Gunnar Copperhammer worked one `train_animal` job (17814) on one tile from tick 289166 to the two-day check at 291600 (`dwarf.frozen-2d (work/Train animal)`), with hunger 61, thirst 78 and rest 86: every want past its threshold, none critical. A want crossing does not interrupt a job (10 § Behavior selection), and the job did not end in two days, though `TRAIN_TICKS` is 400 (08 § Training). Since T-1128 slowed the needs a dwarf can work on to critical rest 45 to 60 hours awake. The hold mark of T-1151 covers duty and shelter, not work.

## What to do

Trace the seed (`THREE_YEARS_WATCH=50332832`) to see why the job lasted two days: a slow worker, a retry that keeps the job, or a walk after the animal. If the job is meant to be that long, decide whether a want past its hold mark should end it at a step boundary (11 § Job steps), with a unit test.
