# T-NEW-script-tunnel-shut-in — The script closes a sapper's tunnel with a dwarf inside

**Source:** the new base, run 52632014901 on 708284a69 · **Kind:** test script · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

Two faults in how the scripted player handles tunnels that sappers dug (`test/scenarios/three_years_fortress.ts`, the walling of tunnels and `three_years_shaft_filled`):

- **Somebody is shut in.** p1-1: on day 394 the script walls the tunnel at 31,17,31 and channels its top at 32,17,32; on day 414 a dwarf starves at 32,17,31, between the two. p4-1: the same on day 919, and two starve on days 940 and 941. In the arm `hauls` two more starve in p4-1 on day 415. The rule that takes a wall down again when it cuts one of the hall's own off (`letOut` in `three_years_open_way.ts`) knows only the walls of its own rule.
- **A way in stays open.** p4-1 lay open at 32,20,31, with no door on the way, at the raids of days 495, 574 and 874. The rule for ways in leaves whatever touches a sapper's tunnel to the older rule, and that one did not close it.

**Check:** both halls replayed with nobody dead of hunger or thirst in a tunnel, and no raid of p4-1 with an open way.

A change here changes the script, so sweeps after it need both trees played with the new script, or a new base.
