# T-1556 — Seven carers in turn run past the wounded dwarf to fetch a bandage from among the raiders

**Closed:** 2026-12-24.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

An ambush on Spring 22, Year 3. Birna lay bleeding at the head of the stair, inside the gate. Eighteen linen cloths lay in the hall, ten tiles from her. Seven carers, one after another, took up the job, ran past her, out through the open gate toward the raiders, met them, fled, and gave the job to the next. She bled to death after thirteen hours. The job was traced in two replays from the same save.

## Why

- `stop_bleeding` takes any bandage before any cloth, however far. The nearest bandages lay at the trade depot outdoors, left there after a trade (no stockpile of the hall takes bandages), and one by the gate, dropped by a fighter.
- `threatOf` in `src/systems/jobs/board.ts` calls a tile threatened only on the hostile's own level and within `THREAT_RADIUS`. The bandage was one level up and beyond the raiders, so it was never "threatened", whoever had just fled from fetching it. The way to it is not asked about.
- T-1547's rule (nobody sets out to a patient with three foes by it) looks at the patient. This patient had none by her.

## What to do

1. After a carer flees while fetching an input, the job passes over that very item, and others whose way led past the same foe, for as long as it remembers the threat. The next carer then takes the cloth indoors.
2. Under a `hearth` alert a treatment takes supplies from inside the shelter first.
3. For a `heavy` bleed the nearest dressing wins over the better one: a cloth at ten tiles beats a bandage at fifty.

It changes world hashes. Also worth a look: bandages bought at the depot stay in the yard for good when no stockpile or hospital asks for them, and nothing says so.

## How to reproduce

A scenario: a bleeding dwarf at the foot of an open stair, five cloths in the room, five bandages on the surface, four raiders between the stair and the bandages, three carers. Today each carer goes up; the wound is dressed only if one gets through.

## Done when

The first or the second carer dresses the wound with the cloth.

## Decision

- The rule of T-1532 for food and drink in a raid (indoors first, and round the foe's ground) now holds for what a carer fetches. It covers parts 1 and 2 without a new memory of single items, and it holds for every job of care.
- Only when nothing is to be had so does one carer try the way past the foe. After its flight nobody follows while the foe stands there.
- Part 3 as "more than ten tiles farther", not "nearer": else a cloth went for a bandage two tiles off, and the clothier's cloth with it. Light wounds, which clot, still wait for the bandage.
- Not done: nothing says that bandages bought at the depot stay in the yard when no stockpile takes them.
