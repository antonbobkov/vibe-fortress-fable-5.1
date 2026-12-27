# T-1773 — Seven dwarves come to the midwinter feast, of fifteen and of twenty-two

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Two feasts, each with drink, meals and a seat for everyone. Year 1: "7 came, and drank for 15." Year 2: "7 came, and drank for 22." The game slows and shows the hall, and the first time one dwarf sat in it. In play-test 48 the hall was full.

## Cause

`Midwinter.hold` (`src/systems/dwarves/midwinter.ts`) calls once, in the hour of sunset, through `Mourning.call`. That is made for a wake: `mayMourn` leaves out who is on duty, eating, drinking, asleep, queued for a job, or at work that may not be broken off. Nobody is asked again. Read in the code; who of my hall fell under which reason I did not count.

## What to do

1. The feast lasts from sunset for four hours. In each of them, all who have not come are called again.
2. Under a Calm alert the squads are off duty for those hours, but for one dwarf on watch where a squad is stationed at a post.
3. Who is eating or drinking comes when he is done; sleepers and patients are left alone.
4. The line is told, and the view goes to the hall, two hours after sunset. It counts who came by then. Drink and meals are used as today.
5. The spec's feast section (`10-dwarves.md`) says so.

## Done when

In a hall of twenty with one squad that drills, under a Calm alert, at least three quarters come, and they can be seen at the tables when the view goes there.

## Decision

The evening lasts eight hours, not four, and the line comes when everyone who can come sits there, two to six hours after sunset: a dwarf walks some seven tiles an hour, and in a hall of 22 the last sat down at the fifth hour. Whoever sits stays to the end. The squads come but for one at each post, and only while nothing at all is warned of; no feast begins with a party due within a day, and an alarm ends it on the spot. Food and drink are set out at sunset as before. Sleepers are called when they wake, and work of the first and second priority is left too, but never a patient or a burial.
