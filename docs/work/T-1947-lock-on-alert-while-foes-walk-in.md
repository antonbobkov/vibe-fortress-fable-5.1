# T-1947 — The alert door waits for those outside while the foe walks in

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule · **Severity:** high · **Size:** S to M · **Needs:** a paired sweep · **Status:** open

Winter 26 of Year 4, an ambush at the gate. Hearth was called at once. Three children were outside, so the hatch below the gate, on Lock on alert, stayed open for `ALERT_LOCK_GRACE_TICKS` (400, eight hours). The children were dead long before. Goblins came down through the open hatch into the hall; I shut it by hand.

The page of the door now says that it waits, how long, and that Locked shuts it now. The rule is the same.

## Proposal

A door on alert gives up waiting when a foe on his feet is nearer to it, by walk, than every dwarf it waits for, and a walk of some ten steps or less away. Grazing animals outside already hold it no longer, and soldiers at their posts do not either (T-1880).

It shuts some dwarves out who would have got in, so it wants the sweep: dead in ambushes and raids, with civilians counted apart.

## Done when

A test with a dwarf far outside, a goblin five steps from the hatch and the alert: the hatch shuts. With the dwarf nearer than the goblin it waits for him.

**Check:** `out/t-playtest-76-saves/26-wi26-ambush-on-kolbein`, `27-wi26-goblins-below-the-hatch`.
