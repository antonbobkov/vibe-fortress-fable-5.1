# T-1819 — The cloth is on the wrong side of the door

**Closed:** 2026-12-27.

**Source:** [the bleeding](../../../reports/audits/2026-12-27-the-bleeding.md) · **Kind:** ui · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** built

## What was seen

Under Hearth with the doors locked a wounded dwarf bleeds to death inside because every bandage and cloth lies outside, or outside because the medics and the cloth are in. His card says so ("the cloth is outside the locked doors. [m] [1] opens them"), but by then he has a hundred and twenty ticks to live, and to open the doors lets in what they were locked against. It is the most common thing that is *missing* when a dwarf bleeds to death in the quiet: a medic hardly ever is, and cloth in the hall never.

## Ideas

1. In the Military panel, beside the alert: "No bandage or cloth in the shelter", while that is so, before the alert is given and after. One line, no announcement.
2. Whatever the game says about making a hospital says why it should stand inside the shelter.
3. Whoever runs in under the alert past a stack of cloth takes one along.

## Done when

A player who looks at Military before he locks the doors knows whether anybody inside can be bandaged.

## Decision

**Ideas 1 and 2 are built, idea 3 is left out** (branch t-loose-ends).

1. The Military panel has the line, at Calm too: `panels.md` § Military, *Cloth in the shelter*.
2. The hint of the first serious wound says to put the hospital behind the doors that lock on alert, and why, and a hospital that stands outside them says so when it is selected. The standing alert "No hospital: [z] [o] makes one." stays short: it comes day after day.
3. A dwarf who runs in carries nothing of his own now. A load would be a third kind beside those of the jobs and of the needs, to be put down wherever the run may end (he flees, faints, turns to a bed or a meal, the alert is lowered, the game is loaded), and without a look at what the shelter holds fifty dwarves would empty the weaver's shop into the hall. That is not cheap, and the line tells the player while there is time to bring some in.
