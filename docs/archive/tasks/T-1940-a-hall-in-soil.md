# T-1940 — A hall dug in soil learns of sappers a day before they come

**Closed:** 2027-01-01.

**Source:** [play-test 75](../../../reports/audits/2027-01-01-playtest-75.md), saves `42-sp20-horde-and-root`, `46-sp23-walled`, `55-au27-horde2` · **Kind:** the game does not say · **Severity:** medium · **Size:** S to M · **Needs:** nothing · **Status:** done

Two hordes with sappers dug into Runehall in Year 3 and killed 11 of 13 and 16 of 18. Gate, drawbridge, bend and traps had beaten a siege of 48 in the autumn before; the tunnel passed them all by. The whole top level of the hall was loam. I had dug it there on Day 3, as the farm must be in soil, and nothing ever spoke of it until the hint on the day before the first of these raids:

> A sapper digs through soil, never rock or anything built: put the gate in rock, dig the moat down to rock, or line the soil with built walls.

The advice is exact. It comes two years late for the plan of a hall, and a day is not enough to line sixty tiles.

**What one wall did.** The same raid from the same save, with one piece of wall in the one-tile passage between the farm and the hall, built within the hour: the sappers came into the farm, stood before the wall for two days and went home with 53 goods. Nobody was hurt. Eleven dead, or none.

**The second time** the farm's mouth had a door and two squads behind it. The tunnel came out in the big stockpile instead, on the other side of the same room.

## Proposal

1. **A season ahead.** In the season before sappers may first come (peril 4: Winter of Year 2), one line, if rooms of the hall lie in soil: "Sappers may come from spring on. They dig through soil: Farm plot #1, Stockpile #1 and Barracks #1 lie in it. [t]".
2. **Threats lists them** under Breakers, while it is so: "In soil: Farm plot #1, Stockpile #1, Barracks #1."
3. **The room's page** says "In soil: sappers can dig in here" where the peril has sappers.
4. Not proposed: weaker sappers. The stop when they are close now names the room and what helps (play-test 75), and the fights were the best of the play.

## Done when

- A hall with a room in soil at a peril with sappers gets the line once, a season ahead; a hall in rock never does. Each has a test.
- Threats names the rooms, and a room lined with built walls is not among them.

## Progress

Built, proposals 1 to 3 (18 § Siege breakers, A hall in soil).

- **What counts.** A zone lies in soil when one of its tiles, under a roof, has on one of its four sides a natural wall of soil that a sapper's tunnel can reach. Rock does not count, nor does a built wall, so a room lined with built walls is not named. Passages and workshops in no zone are not named.
- **When.** Sappers first come in spring of Year 6, 5, 4 and 3 at perils 1 to 4, from renown 20, and never at peril 0 or in the serene vale. The hint (`hint_soil`) comes once, from the winter before, or on the day a room is dug in soil later. Not where the hall has been told of sappers already. Where renown raises the peril, the notice can be shorter than a season.
- **What is left.** A lined room with a floor of natural soil can still be entered from below by a stair; so the hint says "built walls and floors".
- Tests: `test/unit/ui/t1940-hall-in-soil.test.ts`.
