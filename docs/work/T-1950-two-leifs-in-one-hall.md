# T-1950 — Two Leifs, two Ymirs, two Ottars and two Jorunds in a hall of 26

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** content · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

Full names are never given twice, first names are. The lines of a fight use the first name ("Ymir hits a goblin warrior: 9 edge."), and the lists shorten the other half ("J. Asheye"). Of a raid with both Ymirs I could not tell which had been hit.

## Proposal

`makeDwarf` tries again, `NAME_RETRIES` times, when a living dwarf of the hall has the first name already. With more dwarves than names it takes what it gets. Newcomers' draws of chance move, so goldens and halls change: the draw should come from a stream of its own, or the names be settled after all other draws.

## Done when

A wave of 12 into a hall of 25 brings no first name the hall has, while names are left.
