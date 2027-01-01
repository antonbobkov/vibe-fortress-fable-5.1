# T-1947 — The alert door waits for those outside while the foe walks in

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule · **Severity:** high · **Size:** S to M · **Needs:** a paired sweep · **Status:** in progress

Winter 26 of Year 4, an ambush at the gate. Hearth was called at once. Three children were outside, so the hatch below the gate, on Lock on alert, stayed open for `ALERT_LOCK_GRACE_TICKS` (400, eight hours). The children were dead long before. Goblins came down through the open hatch into the hall; I shut it by hand.

The page of the door now says that it waits, how long, and that Locked shuts it now. The rule is the same.

## Proposal

A door on alert gives up waiting when a foe on his feet is nearer to it, by walk, than every dwarf it waits for, and a walk of some ten steps or less away. Grazing animals outside already hold it no longer, and soldiers at their posts do not either (T-1880).

It shuts some dwarves out who would have got in, so it wants the sweep: dead in ambushes and raids, with civilians counted apart.

## Done when

A test with a dwarf far outside, a goblin five steps from the hatch and the alert: the hatch shuts. With the dwarf nearer than the goblin it waits for him.

**Check:** `out/t-playtest-76-saves/26-wi26-ambush-on-kolbein`, `27-wi26-goblins-below-the-hatch`.

## Progress

**Built** on branch `t-door-and-wounded`: a foe on his feet with ten steps or fewer to the door, and fewer than every dwarf it waits for, locks it (`src/systems/buildings/door-foes.ts`, `tickAlertDoors`); the log and the door's page say why; `test/unit/buildings/door-stops-waiting.test.ts`.

**The rule for keeping it**, written on 2027-01-01 before anything was measured. Fights are played again from saves, each by four arms with the same rolls: as before, T-1947 alone, T-1948 alone, both. A fight in which neither rule acts is the same in every arm and counts as no difference. Dead are counted apart for soldiers, other adults and children. Intervals are the middle 95 of 100 of 10,000 draws of whole saves. T-1947 (alone against before, and as part of both against T-1948 alone) stays only if all of these hold, over the saved fights and the forced ones each:

1. Dead a fight, all of the hall: the upper end of the interval is below +0.10.
2. No group (soldiers, other adults, children) has its whole interval above 0.
3. Fights that cost ten or more, or half the hall, are not up by more than 1 in 100.
4. In the fights where the rule acted the dead are not more on average, and fewer foes come through the doors, or later.
5. Long halls in pairs, nine years: the dead and the living at the end are not worse by an interval that leaves out 0, and no more than one hall falls that stood before.

If one of the two fails, it is taken out and the other is handed back alone.
