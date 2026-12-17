# T-1343 — A resting dwarf sometimes turns on the spot: keep it, as a little dance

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
