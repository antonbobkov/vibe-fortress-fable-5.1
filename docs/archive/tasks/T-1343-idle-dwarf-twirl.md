# T-1343 — A resting dwarf sometimes turns on the spot: keep it, as a little dance

**Closed:** 2026-12-17, in 41b390da2.

**Source:** the owner, 2026-12-17 · **Size:** S · **Needs:** — · **Status:** open

## Why

The owner, on the 2026-12-14 daily clip "During an alert, sheltering dwarves get up for a drink and come back to the fire" (`daily/2026-12-14/shelter.png`):

> I noticed that dwarves randomly "rotate" in place. Probably unintentional but very cute. We should keep it, at least occasionally. Maybe a dwarf relaxing in place would just start randomly rotate. Maybe it's a dance.

So the turning is a feature now, not a bug. It must not be "fixed" away by a later look or animation pass.

## What to do

1. Find why sheltering dwarves turn in place in that clip (likely the facing re-picked each tick while standing, or a path step of zero length). Record the cause here.
2. Make it deliberate: a dwarf idling or relaxing in place (sheltering, on break, waiting, at a party) now and then turns through the facings: a short twirl or a little dance of a few turns, then stands still again. Keep it occasional (pick a rate; a dwarf at rest twirls perhaps once every few in-game hours), seeded from the sim RNG or derived from the dwarf id and tick so replays stay the same. It is a look only: no effect on the sim.
3. A happy dwarf may twirl a little more often, a party more so: the dance.
4. Both modes: in graphics the sprite turns through its facings; in glyph mode nothing changes, or the glyph flickers through no colour change (decide; glyph mode may skip it).
5. Spec: the idle-animation section of the graphics spec (`docs/02-systems/` graphics or `docs/04-implementation/` render notes); a line in `docs/fun-features.md` (owner: keep).
6. Clip: an APNG of a twirl for the daily page.

## Tests

- A unit test that a dwarf at rest twirls at the set rate over a long run, and never while walking or working.
- Goldens: unchanged if the twirl never falls on a golden frame; otherwise re-record after looking.

## Cause

The turning in the 2026-12-14 shelter clip (`played-halls`, a raid outside, the hall huddled at the hearth) is T-1186's glance. A huddler faces the hearth's middle, and on the huddle's shiver (beat steps 6 and 8 of its 10) it faces the danger's side. With the raid across the hall from the fire, each shiver turns it a half or a quarter turn and back. The clip's frames (10 a second) sample the 8-a-second beat unevenly, so the turns land on different frames for each dwarf (each has its own beat), which reads as random turning. The glance stays as it is (23 § Need poses).

## Decision

The twirl is its own thing beside the glance (23 § Creatures, The twirl): a resting dwarf (idle, warm, huddle or chat; not at work, seated, walking, or holding a mug or bread) turns twice round through the four facings, a quarter turn every 125 ms, once in a game hour at most, at a tick hashed from its id and the hour: 125‰ an hour, 250‰ for a dwarf content or better, or talking (the dance). Never in the hour it is first seen, never with Reduced motion. Glyph mode has no facing and skips it. Look only: it reads the calendar's tick and changes nothing in the world.

Clip: `out/t-food-fixes-shots/twirl.png` (`node scripts/record.mjs --fixture played-halls --center 26,15,26 --ticks 180 --every 3 --zoom 3 --size 360x240`): the huddler at the hearth's north-west twirls at tick 84090.
