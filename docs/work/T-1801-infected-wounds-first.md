# T-1801 — An infected wound stands in line like a scratch

**Source:** [play-test 58](../../reports/audits/2026-12-27-playtest-58.md), finding 4 · **Kind:** balance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Spring 27: "Modi Ashbeard has developed an infection: the medic will clean it with brightleaf (19 in store)." Summer 4: "Modi Ashbeard has died of an infection." The cleaning was still open in Jobs: "Nobody takes it yet: 7 jobs of the same priority lie nearer the 20 dwarves with the medicine labor."

## Cause

`clean_wound` is made at priority 3 in `src/systems/health/producer.ts`, whether or not the wound is infected. In a hall where nearly everyone may treat, everyone has something nearer. That this alone did it I read from the panel and did not measure.

## What to do

1. Find out first, on the save, why nobody took it in five days.
2. An infected wound that needs cleaning: priority 2, and 1 in its last day. An open wound without infection stays at 3.
3. The line keeps its promise, or says: "nobody has come to it yet".

## How to reproduce

`b00-sp27-the-hall-after-the-siege` in the main checkout's `out/t-playtest-58-saves/` is the first run's Spring 27. For the second run, go on from `b01-sp23-horde-again`; the ambush of Spring 25 gives the wounds.

## What it was

Measured on `b01-sp23-horde-again` and `b02-sp29`: not the priority. The hall had five buckets, and all five were on somebody's back for good: a medic kept the bucket after cleaning a wound, took up a pick for his next job, and the bucket stayed with him, in nobody's stock and in nobody's hand. One was with Modi himself, who was dying for want of it. So one dwarf cleaned all nine wounds, one after another, and Jobs named the wrong reason.

## Decision

- A bucket is put down as soon as the job that needed it is over, and one that is on a back for nothing at once: an old save heals on its first tick.
- An infected wound: priority 2, and 1 once it is a day old. There is no last day: each midnight is a roll of 5%, until the cure is done.
- Jobs and the daily line of the wounded name the bucket as they name a pick; an infection that a free medic has not come to is a line of its own.
- On `b01`, the two infected were cleaned 1,560 and 2,250 ticks after the infection began, and are now after 260 and 400. On `b02`, nine wounds are done in a day, where three were.
- Left as it is: three nights of the cure are three rolls of 5%, so one in seven still dies with the best of care.
