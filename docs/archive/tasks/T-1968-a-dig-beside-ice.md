# T-1968 — A dig beside ice is not told that the ice melts

**Closed:** 2027-01-01.

**Source:** [play-test 77](../../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** fault, text · **Severity:** medium in a cold land · **Size:** S · **Needs:** nothing · **Status:** done

A dig marked beside deep water says "beside deep water: it will run in, and whoever digs there may drown." Beside a frozen river it says nothing: `besideDeepWater` leaves ice out, and for that day it is right.

In the first Spring I dug a farm room up to the frozen river. Nine days later, on Day 21, it thawed, ran into the plot and down the stairs to the next level. I walled it off in time and it was a fine hour, but a new player in a cold land would lose the hall to something the game knew.

**Proposed:** the same count for ice over deep water: "{n} beside ice: in spring it will run in." No change to the dig itself.

**Done when:** the status row and the line after the box say it beside deep ice and not beside a frozen puddle; 24 § Beside deep water says so; unit test.

## Progress

Done: "{n} beside ice: when it thaws, the water will run in.", while the box is drawn and once it is given, and for a bedroom drawn in one box. "When it thaws" and not "in spring", since a land may still be frozen in Spring, as the play-test's was. Nothing beside a frozen puddle, and no change to the dig. **Test:** in `test/unit/ui/t1673-beside-deep-water.test.ts`.
