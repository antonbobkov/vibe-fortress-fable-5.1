# T-1738 — Every goblin party is at its largest since Year 6

**Closed:** 2026-12-26, in 1838cf4bf, a67a8ced2, 8cef3849b, ce58883d0, c9dba2a69.

**Source:** [play-test 51](../../../reports/audits/2026-12-26-playtest-51.md), finding 1 · **Kind:** balance, late game · **Severity:** medium · **Size:** M (measure first) · **Needs:** nothing · **Status:** open

## What was seen

An old hall of peril 2, Spring of Year 6 to Spring of Year 9, with renown 125 to 280. Ten ambushes, raids and sieges in the last two years. Each kind was the same size every time: ambushes of 10, raids of 34, one siege of 66. About 130 goblins fell for 9 dwarves. I met all three raids at Calm, and in two of them I gave no order for the first day.

The dwarves grew from 70 to 105, with five squads, steel plate and two breastplates of deepsilver. The goblins did not grow.

## Cause

`docs/03-content/threat-schedules.md`: a region of peril 2 reads the rows of peril 4 from renown 120, and `PERIL_MAX` is 4 (`src/systems/threats/constants.ts:45`). In those rows the size reaches its maximum early (`calculatePartySize`, `src/systems/threats/schedule.ts:99`):

| Kind | base + renown × perRenown | max | reached at renown |
|---|---|---|---|
| ambush | 5 + 0.15 | 10 | 33 |
| raid | 10 + 0.40 | 24 | 35 |
| siege | 18 + 0.50 | 40 | 44 |

So from the day the hall reads peril 4 (here Spring 7 of Year 6), every party is the largest there is. Renown 125 and renown 280 meet the same goblins.

## What to do

- Do not only add goblins. In the gate passage more of them hardly tell (T-1713 says the same of the hold), and 66 already cost frames: 26 a second at the fastest setting.
- What would tell is another question put to an old hall. Some that the systems could already carry: a party that comes for one thing (the named arm the hall has just bought, the captain's brother), a siege that sits on the road when a caravan is due, two camps that come together after three of their camps were burnt.
- A step above peril 4 for halls past renown 200 could choose among such parties rather than make them larger.

## Done when

- It is measured what a raid and a siege cost a hall of renown 250, in dwarves and in goods, and `threat-schedules.md` says what is meant to happen there.
- Something in Years 7 to 10 comes that did not come in Year 6.

## Decision

- **No party is larger.** Past renown 150 (`OLD_HALL_RENOWN`), at peril 1 or more, two raids in three come for something else ([18 § What an old hall is worth](../../02-systems/18-threats-monsters-and-raids.md)). What was measured, and what is meant to happen, is in [threat-schedules.md § What is meant to happen to an old hall](../../03-content/threat-schedules.md).
- **They lie on the road.** When a caravan is due, the raid camps on its way, out of the traps' reach, and does not come to the gate. Nobody goes: the caravan turns back. One squad is enough to drive it off, and that people is grateful. Because the first of them to fall was nearly always the captain, and the rest then ran after four dead, a party on a road takes no fright from the loss of its captain.
- **He calls one dwarf out.** The captain names the dwarf who last killed one of their captains, or else the one with the most kills, and waits a day before the gate. Send him alone (`[t]` `[s]`), refuse, or fall on them all. The captain has steel, a named warhammer and the dwarf's own skill; with less he lost every time. A dwarf who is beaten is left his life.
- **The weapon he holds decides it**, so the Threats panel says from the warning on when he holds one that he is worse with. The player has two days to change it.
- **Below renown 150 nothing changes.** The aims have a stream of their own, which is not asked before. Two of the saves, day by day, have the hash of the old code until the first raid that falls due past renown 150.
- **Left out.** A raid for one owned thing, which is what thieves and named arms do by now. Two camps that come together, which is only more goblins. A thought for a dwarf who was not allowed to go.
- **Limits.** For five squads in steel the road is an easy fight. The one who is called may be asleep, and then sleeps first; the captain waits for him.
