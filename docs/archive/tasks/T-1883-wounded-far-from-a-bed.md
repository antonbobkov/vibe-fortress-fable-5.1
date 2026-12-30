# T-1883 — Wounded in the deep, and the only bed is 23 levels up

**Closed:** 2026-12-30.

**Source:** [play-test 66](../../../reports/audits/2026-12-30-playtest-66.md), finding 4 · **Kind:** words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

Summer 27 of Year 4: three hollow crawlers at the deepsilver vein, eighteen soldiers waiting for them. We won in four hours. Leif Shaleroot lay in the vein and bled to death in the next four, and no bandage came: the hospital was 23 levels up. The game said that he was wounded and needed care. It did not say that nobody could be there in time, nor what would have helped.

I then built a second hospital by the magma, and on Autumn 11 it had Ranulf Granitevein in a bed within the hour. So the cure is there and is a good one. A player has to think of it alone, after a death.

**Proposed:** once a dwarf is wounded and the way to the nearest hospital bed is longer than it takes him to bleed out at the pace of someone who carries him, say so with the wound, once a season: "The nearest hospital bed is 140 steps away. A hospital down there would be nearer: [z]."

**Check:** `out/t-playtest-66-saves/s37-su27-the-deep-stirs`. A unit test of the line with a near and a far bed.

## What was done

An alert, once a season, with a flash and no pause: "The nearest hospital is 81 steps from Sigrid Hollowaxe, and the blood will not last so far. A hospital down there would be nearer: [z]." (`src/ui/far-bed.ts`). It comes when a dwarf is wounded or is taken up as a patient, a wound that is not light bleeds with no bandage, the nearest bed is 40 steps off or more, and the way takes longer, at 8 tiles an hour, than the blood lasts at the rate it runs. Where a hospital without a bed lies nearer, it says that one wants a bed. No rule of the simulation is changed: the hall only says it.

On the play-test's saves, run on for a while: in `s37` it comes with the first wound at the vein, in `s39` for a dwarf 65 steps from the bed, with the bare hospital that lies nearer; in `s18`, `s24` and `s33` it does not come.

The way is measured from the wounded to the bed, one way. A helper who has to come down first takes as long again, so the line comes rather late than early.

## Progress

- [x] The line, with tests of a near bed, a far one, a hospital with none, and the second wound of a season (`test/unit/ui/far-bed.test.ts`).
- [x] 17 § Player-facing behavior.
- [x] Played on `s37`.

**Gates.** CI run 52800012077 on 11270762a, green; e2e: 70 passed. No golden and no world hash changed.
