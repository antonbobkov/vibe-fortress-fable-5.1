# T-1863 — Dark diamonds in the rock of a cave's tale

**Closed:** 2026-12-29.

**Source:** [faults in the look](../../../reports/audits/2026-12-29-faults-look.md) · **Kind:** fault · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

In the pictures of a raid on a cave, faint darker diamonds stand in the solid rock, one under each boulder and plant of the land above. They came with the raids' tale (12-25 on). Nothing is there, and it reads as something hidden.

**Check:** a test that the rock of a cave's ground is drawn the same under a boulder as beside it; the tale of a cave looked at in the window.

## What was done

- The ground under a boulder or a plant was written into the rock below it, so that it could be drawn from there. It is now kept apart from the rock (`TalePlace.under`, read through `MapReader.groundUnder`), and the rock stays one stuff.
- It shows only where no grass grows above the cave: a desert, a glacier, bare hills.
- **Test:** `t1651-place.test.ts`, the rock of a cave in three kinds of land; it fails without the mend.
- **Looked at:** one cave's tale in the window, in the build before and the build after. The caves that can still be watched in the play-test saves looked through have grass above them and never showed the fault, so a copy of a save was used with its land made desert. The diamonds are there before and gone after, and nothing else in the picture differs.
