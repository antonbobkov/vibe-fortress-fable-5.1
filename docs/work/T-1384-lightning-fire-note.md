# T-1384 — A lightning fire gets a short note with a jump to it

**Source:** the owner's decision, 2026-12-19 (decisions page), on the [fun-features](../fun-features.md) row "Unseen fires" · **Size:** S · **Needs:** — · **Status:** open

## Why

Five lightning fires burned out in one summer, each unseen. The fires stay (a kept fun feature); only the word to the player is new.

## What to do

- When lightning sets a fire, post a short note, e.g. "Lightning set a fire near the pasture", naming the nearest zone or building, with a jump to the tile.
- One note per strike, not per burning tile. No pause.
- Fires out of sight still burn as now.

## Decision

Made by the implementing agent on 2026-12-21, the owner away (ambiguity protocol: the most conservative reading).

- **No simulation hook.** The UI already hears both `LightningStrike { tile }` (06) and the `FireStarted { tile }` that 05 emits when it lights the queued tile at its next materials tick. A `FireStarted` on a tile struck within `LIGHTNING_FIRE_TICKS` = 20 (two materials ticks) is that strike's fire. So `src/systems/weather` and `src/systems/materials` are untouched, world hashes cannot move, and no sweep is needed.
- **A note, not the alert.** The owner's word was "note", and play-test 14 found the `! A fire has started.` alert "loud for what it is". So a lightning fire's line is a note (gray, no flash, never a pause, even with auto-pause on alerts), and it replaces the plain `FireStarted` alert for that fire. Any other fire (magma, a firebrand, a mishap) keeps the alert.
- **The place.** The nearest tile with a zone (a stockpile by its full name) or a building, searched in squares of growing size out to `LIGHTNING_PLACE_RADIUS` = 30 tiles, on the fire's level and the levels above and below (the surface is uneven). The names are the log's usual ones ("Pasture #1", "Carpenter's workshop #1"). With nothing so near: "Lightning set a fire out in the wilds." The focus is the burning tile, so the log's go-to jumps there.
- **One note per strike.** A strike lights one tile, so it has one `FireStarted` and one note; the spread (`FireSpread`) adds none. Two strikes near the same place on one day merge into one line with a count, as identical lines always do, and the merged line goes to the newer fire.
- **Out of sight.** The note is told for every lightning fire on the map, seen or not; the fires burn as before.

## Progress

- 2026-12-21: code, tests, spec edits and decisions done on branch `t-alerts-death-lightning` (8f7144f62); local gates and `test/unit/render`, `test/unit/ui`, `test/golden` green (569 files), no golden moved. CI run 51000326856 started on 8f7144f62. Next: read its result; if green, the final commit with the trailers; if red, fix, run the affected tests locally, then CI once more.
