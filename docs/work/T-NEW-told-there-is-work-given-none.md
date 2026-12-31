# T-NEW — An idle dwarf is told there is work and given none, and stands still; the mend costs lives

**Source:** [errands begun and dropped](../../reports/audits/2026-12-31-errands-begun-and-dropped.md) · **Kind:** fault · **Severity:** medium · **Size:** M · **Needs:** the owner's word if it stays a trade · **Status:** open

## What happens

`JobBoard.hasWork` says that there is work which `mayTake` then refuses: it lies under a shooter's fire, outside the shelter of one who shelters, by a patient with raiders
round him, behind forbidden tiles, or it wants a bow of one who holds an axe. The idle dwarf is told so at each look. He stands rooted, or gets up from his bed, his seat or his
talk. It is the largest such loop by far: some 2,700 dwarf-hours in 144 runs of five days (4,231 with ground kept out of, which is mended).

## What was tried

`hasWork` asked what `mayTake` asks. The loop was gone. But more civilians died in ambushes, and the mend was taken out again. It is on the branch
`t-dithering-word-of-work` (`ee451fafe`: `hasWork`, `heldFromSome` in `src/systems/jobs/board.ts`, two tests in `test/unit/threats/errands-dropped.test.ts`).

- Twenty halls of nine years, with all the mends of that branch: 17.0 dead in ambushes a hall against 12.3, +4.70 (+1.35 to +8.35).
- Forced ambushes on 16 saves, 320 pairs, this mend alone: 1.075 civilians dead a run against 1.009, +0.066 (+0.009 to +0.122). No other mend showed any.

Why is not known. Nearly all the extra dead were running from the raiders. The likely reason, not shown: a rooted dwarf stood indoors, and one who goes about is met out of doors.

## What to do next

1. Find the part that costs the lives. The probe is ready on `t-dithering-probe`: `test/perf/dither/ambush.ts` notes what each of the dead was about before he ran, and who is out
   of doors. The branch `t-dithering-arms-2` holds the mend without its part for fire (`133079296`) and that part alone (`a53d0caf1`). The run was never sent.
2. If they die out of doors on errands of leisure, the mend belongs there: with raiders known on the map, nobody goes out for a seat, a talk or a stroll.

## Done when

The loop is gone, and forced ambushes and the long halls cost no more civilians than before.
