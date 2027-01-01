# T-1921 — An idle dwarf is told there is work and given none, and stands still; the mend may cost lives

**Source:** [errands begun and dropped](../../reports/audits/2026-12-31-errands-begun-and-dropped.md) · **Kind:** fault · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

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
