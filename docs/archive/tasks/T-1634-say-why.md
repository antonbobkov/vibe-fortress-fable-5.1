# T-1634 — Say why: what holds a job with no path, a trade missed, a hunter who waits, and the dead who draw a bone-caller

**Closed:** 2026-12-25.

**Source:** play-tests 40 and 41, and what T-1607 and T-1625 left · **Severity:** minor · **Size:** M · **Needs:** nothing · **Status:** open

## What to do

1. "No path" lists every possible cause. Say the one that holds the job, where the map can tell, and only when the player looks.
2. A caravan leaves with its merchants unconscious and a trade asked for, and nothing says the trade was missed; its leaving alert still offers `[t]`.
3. A hunter holds its shot for a guest on its line for ever, and nothing says so.
4. A bone-caller comes only at schedule peril 4, so halls with many dead in the open below it never meet one.

## Done when

- The Jobs panel and Look name the door, bridge, water, rock or missing stair that holds a job; the general help stays where the map cannot tell. A test for each kind that can be told apart.
- The alert and the line of a missed trade say that the merchants lie unconscious.
- A hunter steps aside for a clear line, gives the hunt up when there is none, and Look says for whom it waits.
- The bone-caller question is decided, with what is expected and what is not measured.

## Decision

- **1, no path.** The line names the cheapest thing to take away: a search from the job to a dwarf who could do it, through what stops a walker at a price, so that a locked door is named before the rock beside it. One thing with its cure, two things both, more than two the general help (`panels.md` § Jobs, *What holds it*). It reads undiscovered tiles as rock, so it tells nothing new of the map. It is worked out when the player selects the job or looks at the tile, and kept for an hour.
  - Look showed a designation with no word of why it waits. It gives the same line now under `Designated: …`. 11 said that Look also names who has claimed the job; that was never built and is out of the spec: the dwarf at the tile is in the same list.
  - A door locked while a job was open leaves the job open, not blocked. The line for an open job nobody free can reach names what holds it as well.
  - Not so: no standing order keeps a dwarf from a place, and there is no alert area. What an alert does to a way is the doors it locks, which are named as such; the dwarves it keeps in are already named ("in shelter").
- **2, the trade.** The day before, the alert says that the merchants lie unconscious and that there is no trade unless one wakes, without `[t]`. When the caravan goes with a trade asked for, the missed-trade alert says why. A trade asked for is forgotten when the caravan packs: the depot went on saying that the trader would go.
- **3, the hunter.** Only soldiers on duty stepped aside, so a hunter stood where it was for as long as the guest did, and Look said "Hunt". It walks up to six tiles to a clear line now. After 100 ticks held (two hours) it gives the hunt up for 300, with a note that names who stood in the way, and the job says "no clear shot". It never shoots through, as a soldier does after a while: the deer is no danger to the guest.
- **4, the bone-caller.** Many dead do draw one: from schedule peril 2, with ten bodies or more in the open at the warning. Year 3 stays the first year, and the warning says that the dead left lying drew it and how many lie there. What was warned of comes, whatever is buried since; to bury them still pays, for it raises only what it can see.
  - Expected at peril 2 and 3: rare. A body is bones after about three weeks, so ten of them are the dead of one lost fight, an ambush or a cold spell, and there is about one raid a year. Expected at peril 4: nothing new, since every raid that may have one there has it already.
  - This is wider than the design (`reports/designs/`, the unquiet dead, row 9 and section 10), which starts at the top row and widens on a measurement. The condition is narrow, the player can prevent it, and Year 1 and 2 are left out, so it is taken as small enough.
  - Not measured: how often a hall at peril 2 or 3 has ten bodies in the open at a warning, and the deaths it adds. The threshold is a guess.
