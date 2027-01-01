# T-1918 — A hunting party waits six hours for one who eats

**Closed:** 2026-12-31.

**Source:** [play-test 72](../../../reports/audits/2026-12-31-playtest-72.md), question 2 · **Kind:** rule · **Severity:** medium · **Size:** S · **Status:** done

## What was seen

Squads sent at a beast of the caverns gather first (T-1902). Some twelve hunts in Years 5 and 6, nobody dead in any of them: the gathering is worth it. But in most of those I watched it did not end with everybody there. It ended because its time was out (`GATHER_WAIT_TICKS`, six hours), and the party then walked in strung out over 50 to 100 steps, as if it had not gathered:

| Hunt | Sent | What held them | What happened when the time was out |
|---|---|---|---|
| Spring 12, Y5 | 11 | two eating, two on a break, one going to bed | three who had waited went to bed; Katla Stormshield met the troll alone for two hours |
| Spring 22, Y5 | 17 | always one eating or drinking | five reached the troll within an hour of one another; the panel said "one by one, about 100 steps" |
| Autumn 3, Y5 | 11 | four of eleven there after three hours | four at the troll, the rest behind |
| Winter 2, Y6 | 11 | not looked at | Katla first, alone for some three hours |
| Winter 21, Y6 | 10 | not looked at | Snorri alone with the troll for four hours, wounded |
| Summer 1, Y5 | 11 | nobody | went in together after four hours: dead in two hours, nobody hurt |

Only good mail kept these first ones alive.

## Proposal

1. The party sets out as soon as **two thirds of those it counts are there, and at least four** (or all, if fewer were sent). Whoever comes late follows.
2. It walks as one: for the first to go in, the rule that already holds near the prey (`MUSTER`, 16 § Going together) holds for whoever gathered: nobody of them goes more than some ten steps ahead of the slowest of them.
3. Who stands and waits keeps his hunger and thirst for the time of the hunt, or else eats before he comes, not both: today a soldier waits six hours and then goes to bed.

## Check

`test/scenarios/gather-arena.ts` with one member who eats at the start: dead and wounded of ours, and how long the first stands alone, today and with 1 and 2. In play: `out/t-playtest-72-saves/stormcrown-y5-spring12-second-troll.deepholm`.

## Decided and built

All three, with these limits (16 § Squads, Gathering first; `combat/gather.ts`):

- The party sets out when two thirds of those it counts are there and at least four, or all if fewer were sent. When the time is out, those who are there go, as one too.
- It walks as one: who is more than ten steps ahead of the last of them stands until he is nearer. Whoever comes late follows and is not waited for.
- Who stands there or has set out puts off meal, bed and talk until the creature is dead, for a day at most, but for a critical need. Left out: that he eats before he comes. He may, but nothing makes him.

## Measured

`t1902_gather_arena`, 300 fights a row, paired with the old rule (runs 53072850679, 53075630447, 53078329330). `cave` is the site of T-1902, a short way in; `far` is new, a winding way of some 90 steps, with members who come late. Dead of ours:

| Fight | Before | Now | Difference |
|---|---|---|---|
| far, ten in iron, troll, four late | 0.42 | 0.21 | -0.21 ± 0.07 |
| far, ten in iron, troll, nobody late | 0.36 | 0.14 | -0.22 ± 0.06 |
| far, ten in iron, troll, two late | 0.38 | 0.15 | -0.23 ± 0.06 |
| far, five in iron, troll, two late | 0.71 | 0.62 | -0.09 ± 0.06 |
| far, three with spears, two crawlers, one late | 1.46 | 1.40 | -0.06 ± 0.06 |
| far, ten in iron, four crawlers, four late | 0.00 | 0.00 | none |
| cave, three with spears, two crawlers | 1.26 | 1.24 | -0.01 ± 0.02 |
| cave, five in iron, troll | 0.44 | 0.44 | 0.00 ± 0.06 |
| cave, ten in iron, troll | 0.14 | 0.15 | +0.01 ± 0.04 |

- On the long way the rule helps, on the short one it changes nothing; the gain of T-1902 (1.24) is kept.
- **Which part helps** (the rules added one after another, so each is measured on top of those before it, and not alone):
  - two thirds instead of all: nothing shown (-0.06 ± 0.06, +0.01 ± 0.02 and none; and with the other rules on, 0.13 dead when all must be there and 0.15 when two thirds are enough); on the short way the fight of ten ends some 30 ticks sooner;
  - the walk as one, only for a party that was enough: nothing shown;
  - the walk as one for those left when the time is out too: five in iron -0.09 ± 0.07, ten with late ones -0.06 ± 0.06, three with spears -0.06 ± 0.06;
  - meal and bed put off until the creature is dead: ten in iron -0.16 ± 0.06 and -0.17 ± 0.07, the largest part; nothing for three and five.
  The first two stay because they were decided and do no harm.
- The `far` site and the rule that those left when the time is out walk as one were made after the first run had shown no gain on `cave`. So `far` was chosen to show the fault, not drawn at random.
- In play (`stormcrown-y5-spring12-second-troll`, 17 sent, one game each way, `t1918_hunt_replay`): both set out after about six hours. After twelve hours four were within nine steps of the troll before, and nine now. Dead after 13.8 hours before, 12.6 now; nobody of ours hurt in either.
- Not measured: the ambush of T-1903 (2.60 to 1.84), whose rules are not touched.
