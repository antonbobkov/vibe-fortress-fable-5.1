# T-1738 — Every goblin party is at its largest since Year 6

**Source:** [play-test 51](../../reports/audits/2026-12-26-playtest-51.md), finding 1 · **Kind:** balance, late game · **Severity:** medium · **Size:** M (measure first) · **Needs:** nothing · **Status:** open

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
