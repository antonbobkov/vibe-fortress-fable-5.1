# T-1896 — A thirsty dwarf in shelter sets out for water in a cavern that is kept out of, again and again

**Closed:** 2026-12-31.

**Source:** [the tick after an alarm](../../../reports/audits/2026-12-31-the-tick-after-an-alarm.md) · **Kind:** fault · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done 2026-12-31

Seen in the hall of Year 12 (save `s32-sp2-y12` of play-test 63) with Hearth sounded and a cavern that is kept out of.

## What happens

Two thirsty dwarves stand still for 48 and 136 ticks. On each tick the first begins an errand for water (from 85,43,7 to 74,38,10), drops it on
the next, and begins it again; the other the same (from 67,43,4 to 72,44,10). They move only when something else comes up.

The water lies in the cavern that is kept out of. `leaveShelterForNeed` (`brain.ts`) lets a dwarf take a drink there for a thirst that
is not critical, and `leavesBelow` ends an errand for such a thirst that leads there. Neither knows of the other.

## What could be done

What a dwarf in shelter goes to for a thirst or hunger that is not critical leaves out the tiles that are kept out of, as the rule of 18 § Cavern
monsters, Keep out, has it for one who is not in shelter. It is a change of what happens in the world, so it was not made with the
speed. It would save time too: these two make most of the searches of the 300 ticks after the alarm.

## Done when

A test holds a thirsty dwarf in shelter, whose nearest water lies in a cavern kept out of: he stays, or goes to other water, and begins no
errand that ends on the next tick.

## Progress

Done as proposed, and the wider question with it: [the report](../../../reports/audits/2026-12-31-errands-begun-and-dropped.md).

- `leaveShelterForNeed` leaves out ground that is kept out of or where one of us fell. A critical need goes there only when nothing off it serves, and the player is
  told when the way goes past the beast.
- An open job on ground kept out of counts for nobody, is set aside within the hour and says so.
- A medic at her drill whom a foe calls stays with her squad.
- A hospital does not count the last splint against itself.
- A soldier put on duty as he runs turns at once.
- A raider goes on to the thing he saw.
- A bed, a seat or company behind forbidden tiles is out of reach.

Tests: `test/unit/threats/errands-dropped.test.ts`, each failing without its mend. The word of other work that is given to nobody was mended too and taken out again: it may cost lives in ambushes (T-1921-told-there-is-work-given-none). Filed besides: T-1923-a-soldier-sent-to-and-fro, T-1922-an-errand-whose-way-leads-past-a-foe.

The mends that stay were measured again on their own, since twelve halls had shown more dead in ambushes: no harm in 320 forced ambushes, 576 sieges and 28 pairs of nine-year halls. The twelve halls were chance.
