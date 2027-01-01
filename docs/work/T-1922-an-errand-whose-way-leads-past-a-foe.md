# T-1922 — An errand whose way leads past a foe is begun again and again

**Source:** [errands begun and dropped](../../reports/audits/2026-12-31-errands-begun-and-dropped.md) · **Kind:** fault · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What happens

A tired dwarf sets out for his bed. The way leads past a goblin. He sees it, runs back a few tiles, forgets it, and sets out for his bed again. A hauler does the same
with one load after another.

- **A bed, a meal, a drink, a seat.** The save `60-s17-au9-goblins-tomorrow` (Hearth from tick 100, Calm at 700), dwarf 184549553 from tick 1840: he is at 75,44,24
  and his bed at 58,37,24. He sets out at 1848, runs back at 1862, sets out at 1876 and runs back at 1912. About 600 dwarf-hours in 48 saves, in sieges nearly all.
- **Hauls, harvests, a body's gear.** The largest is hauling: 900 to 1,100 dwarf-hours, some 400 dwarves. The job itself is held back after a few flights (11 § Job
  steps, *Turned back*), but the dwarf takes the next one, whose way is the same.
  In `67-s13-su16-siege-coming` with the Hearth alert, 21 crated animals wait at one spot from tick 2923. Each is a job of its own with three flights of its own:
  some twenty dwarves set out for them and run back, over and over, for 600 ticks.

What is asked today is whether the *goal* lies near the foe (10 § Behavior selection, step 1; 11 § Assignment). Nothing asks about the way.

## What could be done

When a dwarf runs from a foe, he keeps in mind what he was going to: the foe, and the goal. For a few hours he sets out for nothing beyond that foe unless the
need is critical. "Beyond" can be asked cheaply once: whether the walk to the goal passes a tile the foe reaches in its next steps (the ground drawn for meals in
10 § Eating and drinking does this already, `foeGround`). A tired dwarf would then sleep where he is safe, or work on his own side.

It changes who sleeps, eats and works in a siege, so it wants the paired sweep, and a look at whether anybody starves on the safe side.

## Done when

A test holds a tired dwarf with a foe on the only way to his bed: he turns back once, and lies down or works on his side. The probe's hours for a need dropped at a
threat scan fall by half or more on the siege saves.

## Progress

Branch `t-word-of-work-arm-past` (`9e0d2accc`), on top of `e2e6b7530` of `t-word-of-work`. For `FLED_AVOID_TICKS` after his last flight a dwarf sets out for no want and takes no job when every way there leads over the
ground of the foe that drove him off, or of a party on the map (`roundFled` in `foe-ground.ts`, `andRound` in `brain.ts`, `liesPast` in `board.ts`). A critical need, a patient, a lever and a call are never held.

**Written down before the runs.** Each against `e2e6b7530`, this alone:

- forced ambushes, 16 saves, two modes, rolls 10 to 29 (640 pairs); sieges fought again, 12 saves, two modes, 24 rolls (576 pairs); the probe over the 48 saves in three modes;
- it goes in when neither ambushes nor sieges show more dead (all dead, and civilians: the interval holds 0 or lies below it, and the middle is at most +0.03 a run in ambushes and +0.1 a siege), when the
  probe's hours for work and wants dropped because of a foe fall by half or more on the siege saves, and when a tick gets no slower by more than 5%. Else it stays out.

**What the fights say** (runs 53097419513 and 53092045099; the intervals draw the saves and the rolls):

| | pairs | all dead a run | civilians |
|---|---|---|---|
| forced ambushes | 640 | 1.83 to 1.75, −0.08 (−0.21 to +0.04) | 0.98 to 0.91, −0.07 (−0.18 to +0.02) |
| sieges again | 576 | 4.44 to 4.37, −0.08 (−0.32 to +0.17) | −0.10 (−0.24 to +0.02, saves drawn) |

No more dead in either.

**What the probe says** (run 53101075680, 48 saves in three modes): hours of work and wants dropped because of a foe on the twelve siege saves fall from 1,623 to 1,145, by 29%, and on all 48 from 1,931 to
1,338, by 31%. Half was asked. **So it stays out.**

**Why not more.** The same dwarf does turn back once (445 such runs of errands become 260). What is left is mostly two things the mend does not reach:

- *one job, several dwarves*: each sets out for the same load or wall, each is driven off for the first time, and none knows what the last one saw (in `63-s22-su9-siege`, three dwarves and 26 to 29
  hours on one load). A job would have to remember the foe's ground, not only the dwarf;
- *care for the wounded* (bones, wounds, feeding), which the mend never holds: in `67-s13-su16-siege-coming` one broken bone is set out for 31 times by six dwarves.

**Where it stands.** Branch `t-word-of-work-past` (`309e77a3a`) has it finished on the code of T-1921 and T-1923: code, spec text in 10 and 11, and two tests that fail without it (a tired dwarf and his bed; a
hauler). Whoever takes this up begins there, with the job's memory added, and measures again. The speed of it was not measured.
