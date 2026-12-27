# T-1801 — An infected wound stands in line like a scratch

**Closed:** 2026-12-27.

**Source:** [play-test 58](../../../reports/audits/2026-12-27-playtest-58.md), finding 4 · **Kind:** balance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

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
- Measured, the old code against the new. `b01`, 14 days: the two infected were first cleaned 1,557 and 2,252 ticks after the infection began, now 255 and 395. `b02`, 6 days: in the first day three of the nine wounded were cleaned, now all nine.
- Modi of `b02` dies in both runs. He is cleaned a fifth of a day sooner, and the roll at midnight takes him in the cure. One run of a save proves nothing about how many live: that was not measured.
- Left as it is: the cure takes three nights, each with a roll of 5%, so about one in seven still dies with the best of care, fewer with salve.
