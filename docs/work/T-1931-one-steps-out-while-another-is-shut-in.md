# T-1931 — A foe steps out of the door while another is shut in

**Source:** reports/audits/2027-01-01-faults-in-the-fights.md, 12.

A foe who steps out at the door counts as inside for an hour more (16 § Squads, *A foe inside the doors*), so that soldiers do not go to their meals and get up again each time he steps in and out. That holds only while nobody else is inside. With a second foe in the halls, the first is forgotten at the next look.

Mostly the second one keeps the soldiers up by himself. He does not when they cannot walk to him, as with one behind a locked door or in a dug-out pocket. Then they are let go and called again each time the first one steps in. Shown in a test hall: with one foe, the soldiers are still called after he has stepped out; with another shut in a room of his own, they are not.

**Proposal.** `FoesInside` keeps, for each foe, the tick he was last seen in, and drops him `INSIDE_STAY_TICKS` after that. The new field is optional and absent in older saves.

**Done when**
- A test with one foe shut in and one who steps in and out ends a soldier's meal once, not each time.
- A load in the middle gives the same world, by hash.
- A paired sweep shows no more soldiers dead or worn out than before.
