# T-1918 — A hunting party waits six hours for one who eats

**Source:** [play-test 72](../../reports/audits/2026-12-31-playtest-72.md), question 2 · **Kind:** rule · **Severity:** medium · **Size:** S · **Needs:** a measurement (`gather-arena`) · **Status:** open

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
