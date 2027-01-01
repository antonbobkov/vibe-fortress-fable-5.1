# T-1921 — An idle dwarf is told there is work and given none, and stands still; the mend may cost lives

**Closed:** 2026-12-31.

**Source:** [errands begun and dropped](../../../reports/audits/2026-12-31-errands-begun-and-dropped.md) · **Kind:** fault · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** done

## What happens

`JobBoard.hasWork` says that there is work which `mayTake` then refuses: it lies under a shooter's fire, outside the shelter of one who shelters, by a patient with raiders
round him, behind forbidden tiles, or it wants a bow of one who holds an axe. The idle dwarf is told so at each look. He stands rooted, or gets up from his bed, his seat or his
talk. It is the largest such loop by far: some 2,700 dwarf-hours in 144 runs of five days (4,231 with ground kept out of, which is mended).

## What was tried

`hasWork` asked what `mayTake` asks. The loop was gone. But more civilians died in ambushes, and the mend was taken out again. It is on the branch
`t-dithering-word-of-work` (`ee451fafe`: `hasWork`, `heldFromSome` in `src/systems/jobs/board.ts`, two tests in `test/unit/threats/errands-dropped.test.ts`).

- Twenty halls of nine years, with all the mends of that branch: 17.0 dead in ambushes a hall against 12.3, +4.70 (+1.35 to +8.35).
- Forced ambushes on 16 saves, 320 pairs, this mend alone: 1.075 civilians dead a run against 1.009, +0.066 (+0.009 to +0.122). No other mend showed any.

This is weaker than it looks. The other mends of the branch showed +3.00 in twelve halls too, and that was chance: one hall on one code has 13 or 42 dead in ambushes by a few thrown
rolls. So the halls prove nothing here. The forced ambushes stand, as one arm of six whose interval lies just above 0. Nearly all the extra dead there were running from the raiders.

The guess was that a rooted dwarf stood indoors and was safe there. It is not shown for this mend. For the mends that stayed it is wrong: as many are out of doors as before.

## What to do next

1. Play the forced ambushes again with other rolls (rolls 10 to 29, the mend alone), before anything else. Without a harm there, the mend can go in.
2. If the harm is there again, find its part. `test/perf/dither/ambush.ts` on `t-dithering-probe` notes what each of the dead was about before he ran, and who is out of doors. The branch
   `t-dithering-arms-2` holds the mend without its part for fire (`133079296`) and that part alone (`a53d0caf1`).
3. In the long halls, play the same few halls by several paths of chance on both trees (a game's name ending in `:<day>-<n>`), never single halls.

## Done when

The loop is gone, and forced ambushes and the long halls cost no more civilians than before.

## Progress

Branch `t-word-of-work`, from `5d7703be5`. Scripts: `test/perf/dither/` on `t-dithering-probe`.

**Read from the old run, by mode** (52986767471, rolls 0 to 9): without the alert +0.056 civilians and −0.038 soldiers; with it +0.075 civilians, +0.119 of all. Under the alert the mend had a side effect that
nobody had seen. A dwarf who shelters and is given nothing sat down to idle or to a talk wherever he liked. Before, the false word of work sent him back to his shelter at the next tick. In the save of the
horde the hours at a need or a talk went from 1,412 to 2,614 in 400 ticks. `sheltersNow` in `brain.ts` sends him back to the shelter; then they are 1,412 again.

**Written down before the run.** Forced ambushes, the same 16 saves, with and without the alert, rolls 10 to 29: 640 pairs for each arm.

- `base` is `5d7703be5`; `work` is `1b1af0cc2`, the mend as it was, on today's code; `shelter` is `e817a3848`, the same and back to the shelter.
- Counted: civilians dead a run (this decides), all dead a run, and each mode apart. Whole saves are drawn for the interval, as before.
- `work` is judged on the old and the new rolls together (960 pairs). `shelter` is judged on the new rolls alone, as it was made after the old were read.
- `shelter` goes in when its interval for civilians holds 0 or lies below it, its middle is at most +0.02, and all dead show no harm either. If it does not pass and `work` does, `work` goes in. If neither passes,
  the parts are played apart, and only what is harmless goes in.

**What came out** (run 53088093861, 640 pairs for each arm; in brackets the middle 95 of 100, whole saves drawn):

| Civilians dead a run | Before | After | Change |
|---|---|---|---|
| `work`, rolls 10 to 29 | 0.981 | 0.986 | +0.005 (−0.027 to +0.041) |
| `work`, all 960 pairs | 0.991 | 1.016 | +0.025 (−0.003 to +0.057) |
| `shelter`, rolls 10 to 29 | 0.981 | 0.978 | −0.003 (−0.053 to +0.050) |

All dead a run: `work` +0.005 (−0.053 to +0.075), `shelter` +0.020 (−0.045 to +0.098). Both pass by the measure above, so `shelter` goes in. The old interval (+0.009 to +0.122) drew whole saves and left out the chance of ten
rolls in each; with that in, the same 320 pairs give −0.019 to +0.166.

**The sieges fought again** (run 53092045099, 12 saves, two modes, 24 rolls, 576 pairs): all dead a siege 4.52 to 4.44, −0.08 (−0.48 to +0.27, saves and rolls drawn). No harm there either.

**What the probe says** (run 53101075680, 48 saves in three modes, 525,000 dwarf-hours): told of work and given none, 898 dwarf-hours to 1; to and fro between "no job" and work, 2,089 to 404. Work and wants dropped
because of a foe go up, 1,668 to 1,931: those who stood there now set out, and some are turned back (T-1922).

**Both mends that go in, together** (this and the half of T-1923), against the code before them, with saves and rolls drawn: ambushes +0.01 dead a run (−0.09 to +0.13), sieges −0.14 dead a siege (−0.58 to +0.22).

**Speed** (run 53103444202, before and after in turn on one machine): no slower. Twelve siege saves with and without the alert, 1,000 ticks each: 5.47 ms a tick before, 5.45 after (the jobs 0.99 and 0.99). The
repository's own probes: the reference fortress 4.33 to 4.23 ms, a siege of the sixth year 5.47 to 5.19 ms, the same worlds to the last bit; differences of this size are the machine's.

After the measurements `sheltersNow` was made to ask who has no shelter as the jobs do, with no search of its own: the same worlds on the twelve siege saves, with and without the alert, after 3,600 ticks (run 53106594751).
The fights were fought before T-1916 and T-1918 came in; the tests are green with them.
