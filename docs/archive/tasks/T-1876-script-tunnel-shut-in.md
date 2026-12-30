# T-1876 — The script closes a sapper's tunnel with a dwarf inside

**Closed:** 2026-12-30.

**Source:** the new base, run 52632014901 on 708284a69 · **Kind:** test script · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

Two faults in how the scripted player handles tunnels that sappers dug (`test/scenarios/three_years_fortress.ts`, the walling of tunnels and `three_years_shaft_filled`):

- **Somebody is shut in.** p1-1: on day 394 the script walls the tunnel at 31,17,31 and channels its top at 32,17,32; on day 414 a dwarf starves at 32,17,31, between the two. p4-1: the same on day 919, and two starve on days 940 and 941. In the arm `hauls` two more starve in p4-1 on day 415. The rule that takes a wall down again when it cuts one of the hall's own off (`letOut` in `three_years_open_way.ts`) knows only the walls of its own rule.
- **A way in stays open.** p4-1 lay open at 32,20,31, with no door on the way, at the raids of days 495, 574 and 874. The rule for ways in leaves whatever touches a sapper's tunnel to the older rule, and that one did not close it.

**Check:** both halls replayed with nobody dead of hunger or thirst in a tunnel, and no raid of p4-1 with an open way.

A change here changes the script, so sweeps after it need both trees played with the new script, or a new base.

## What it was

- **p1-1:** a hauler crossed the top of the tunnel just as its channel opened, and fell onto the stair under it. The wall beside him had been built two hours before.
- **p4-1, shut in:** a raid had opened the ground over a tunnel's stair, so the script took it for a top and channelled it. A room of the hall was reached by that stair alone, and a builder and a planter were in it.
- **p4-1, left open:** the tunnel of day 287 ended in a stair beside a hollow's ramp. Its wall went up behind that stair. The ramp could not be channelled without opening the stair's foot, and nothing was done instead.

## Changed

Only the script (`test/scenarios/three_years_fortress.ts`, `three_years_open_way.ts`):

- A top that is to be channelled is walked round where it can be. It is not channelled while somebody is in the pocket under it, or while a room of the hall hangs on its stair.
- Whoever is shut in behind a tunnel's wall is let out (`letOutOfTunnels`): one wall he can step through comes down, with a floor laid where it stood over open air. Nothing is closed there until he is out, by the tunnel's keepers or by the soil's lining.
- A walled tunnel that is still a way in is closed by a wall inside the hall (`closeTunnelWay`), once its keepers are done or after three days.

`test/unit/t1876-let-out-of-tunnel.test.ts` fails without each of them, except the walking round, which has no test of its own.

## Measured

Nine years each, run 52711338276, on the base's code (`708284a69`) with the new script and on this branch: p1-1, p4-1, p4-2 and p4-3. Nobody died of hunger or thirst, and no raid found a way in open. The way in p4-1 was walled on day 288 (day 326 on the branch).

- Nobody was shut in by a tunnel in that run, so the letting out was not used in it. An earlier form of it let the hauler of p1-1 out within the day (run 52693218221). In p4-1 on the branch that form took down walls he could not step through, and he starved; the present form is shown only by its unit test.
- The room under a stair did not come up again either; that rule too is shown only by its unit test.
- The two of the arm `hauls` (p4-1, day 415) were not replayed.
- p4-2 falls on day 114 to 115 on this branch. It fell in Year 2 before this change too (run 52669603560), so it is not the script's doing.
