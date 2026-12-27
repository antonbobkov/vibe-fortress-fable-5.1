# T-1815 — Most dwarves bleed to death

**Closed:** 2026-12-27.

**Source:** [the unmeasured](../../../reports/audits/2026-12-27-the-unmeasured.md), surprise 6 · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Of 620 dead in 28 halls of the script 395 bled out, 211 were killed outright and 14 died of an infection. Nobody has looked into it.

## What to find out

1. Where they bleed out: on the field with foes about, on the way, in a bed waiting for a medic, or alone and unseen. How long it takes from the wound to the death, and how much of that time somebody could have come.
2. What was missing: a medic, a free hand, cloth, a bed, a way; or nothing, and the time was too short all the same.
3. The same in the saved halls of the play-tests, where the player has a hospital: the script's halls may simply have none.

## Done when

It is known which share a good hospital would have saved. A wound to a limb, seen at once in a hall with a medic and cloth, is survived nearly always; one left on the field is not. If the rules say otherwise they are mended, and the player is told in time what is missing.

## What was found

Built 2026-12-27 on branch t-bleeding; the figures are in [the bleeding](../../../reports/audits/2026-12-27-the-bleeding.md).

- Six in ten bled to death with the foe beside them to the end. That is the fight, and stays as it was.
- The rest died in the quiet, with a medic, cloth and a way there. The board sent whoever stood nearest to the wounded one, who then walked to the store and back; the blood ran on while the bandage was put on; medics at table, abed, at a post or about lesser care were passed over; and a bandaging a foe had broken up waited a hundred ticks.
- Mended (11 § *Who brings the bandage*, 16 § *A medic leaves the post*, 17 § *A hand on the wound* and *Halfway*, 18 § Keep out, *The wounded*): of the wounded who lie in the quiet 70 in 100 are dressed in time, where it was 53, in the script's halls and the played ones alike; of those with 200 ticks to live nine in ten. Sieges are no easier and not clearly harder (37 dead in 36 before, 44 in 35 after; 29 and 30 in 11).
- A good hospital would have saved one in five of the played halls' bled, one in nine of the script's; now one in fourteen and one in twelve.
- Left: cloth on the wrong side of a locked door (T-NEW, [the cloth behind the door](../../work/T-1819-the-cloth-behind-the-door.md)).
