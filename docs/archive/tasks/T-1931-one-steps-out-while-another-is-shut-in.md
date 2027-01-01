# T-1931 — A foe steps out of the door while another is shut in

**Closed:** 2027-01-01.

**Source:** [faults in the fights](../../../reports/audits/2027-01-01-faults-in-the-fights.md), 12 · **Kind:** fault · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

A foe who steps out at the door counts as inside for an hour more (16 § Squads, *A foe inside the doors*), so that soldiers do not go to their meals and get up again each time he steps in and out. That holds only while nobody else is inside. With a second foe in the halls, the first is forgotten at the next look.

Mostly the second one keeps the soldiers up by himself. He does not when they cannot walk to him, as with one behind a locked door or in a dug-out pocket. Then they are let go and called again each time the first one steps in. Shown in a test hall: with one foe, the soldiers are still called after he has stepped out; with another shut in a room of his own, they are not.

**Proposal.** `FoesInside` keeps, for each foe, the tick he was last seen in, and drops him `INSIDE_STAY_TICKS` after that. The new field is optional and absent in older saves.

**Done when**
- A test with one foe shut in and one who steps in and out ends a soldier's meal once, not each time.
- A load in the middle gives the same world, by hash.
- A paired sweep shows no more soldiers dead or worn out than before.

## Progress

- **Built on `t-loose-ends`** (16 § Squads, *A foe inside the doors*; `combat/foe-inside.ts`): who steps out counts as in for an hour, whether others are still in or not. New state `inside.out`, only for
  who stepped out while another stayed in; absent in older saves and in a hall that never meets the case, whose world hash stays. Test in `test/unit/combat/t1825-come-when-called.test.ts`, with a load in
  the middle: 16 calls and 16 broken meals without the mend, 4 and none with it.
- **Written down before the run:** sieges and forced ambushes fought again, this alone against its parent, by the same seeds. It goes in unless the interval of all dead lies wholly above 0.
- **What the fights say** (run 53127161974; the intervals draw saves and rolls). Forced ambushes, 640 pairs, 12 with another count of dead: 1.898 to 1.892, -0.006 (-0.041 to +0.017). Sieges again, 576
  pairs, 8 with another count: 4.377 to 4.389, +0.012 (-0.005 to +0.047). No harm shown, so it goes in; it is seldom met, and no good for lives is shown either. No halls were swept: they say less than these.
