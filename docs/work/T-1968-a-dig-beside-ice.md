# T-1968 — A dig beside ice is not told that the ice melts

**Source:** [play-test 77](../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** fault, text · **Severity:** medium in a cold land · **Size:** S · **Needs:** nothing · **Status:** open

A dig marked beside deep water says "beside deep water: it will run in, and whoever digs there may drown." Beside a frozen river it says nothing: `besideDeepWater` leaves ice out, and for that day it is right.

In the first Spring I dug a farm room up to the frozen river. Nine days later, on Day 21, it thawed, ran into the plot and down the stairs to the next level. I walled it off in time and it was a fine hour, but a new player in a cold land would lose the hall to something the game knew.

**Proposed:** the same count for ice over deep water: "{n} beside ice: in spring it will run in." No change to the dig itself.

**Done when:** the status row and the line after the box say it beside deep ice and not beside a frozen puddle; 24 § Beside deep water says so; unit test.
