# T-1261 — Continue loads the older of two saves made at the same game tick

**Closed:** 2026-12-16, in e101f7a6c.

**Source:** play-test 17 (`reports/audits/2026-12-16-playtest-17.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

I paused, designated a stairwell and rooms (no tick passes while paused), and pressed F5. Continue then loaded the save from before the designations: the work was gone from the map. Load's first entry was the right one.

`newestPlayable` in `src/app/game.ts` (~2751) takes the save with the highest `calendar.tick`, and on a tie keeps the one it met first, the older:

```ts
if (newest === null || save.header.calendar.tick > newest.header.calendar.tick) newest = save;
```

`docs/02-systems/24-ui-and-input.md` § Main menu says Continue "loads the newest save that is not a final one". A save made later at the same tick is newer. Taking the highest tick also means a player who loads an older save, plays a little and saves, gets the longer game back from Continue, not the one they just played.

The Load list does not help to tell them apart: same-tick saves have the same line, "Silverstair · Day 7 of Autumn, Year 4 · 80 dwarves · 77,572 ☼", five times over (`reports/audits/2026-12-16-playtest-17/load-list-ties.webp`).

## What to do

- Continue takes the save written last (its save time), as Load's first entry is. If the tick must stay the key, break a tie by the save time.
- Decide: should Load's lines show the save's time (or a short "saved 2 min ago") so same-day saves can be told apart?

## Spec

- `docs/02-systems/24-ui-and-input.md` § Main menu: "the newest save" means the one written last.

## Tests

- A unit test: two saves with the same tick, written in order A then B; `newestPlayable` gives B.
- A unit test: a save with a lower tick written last is the one Continue loads.

## Decision

- Each `saves` record keeps the wall-clock time it was written (`writtenAt`, unix ms; not in the save blob, so the save format is unchanged). An older record has none; a `manual-<unixMs>` id gives its own time.
- `Continue` loads the save written last (not final), whatever its tick; a save of unknown time counts as older than any with one; ties by tick, then id.
- The Load list orders each group the same way (written last first) and ends each row with `· saved 2026-12-16 14:32:05` (local time, to the second, so two same-tick saves a few seconds apart differ). Absolute rather than "2 min ago": it needs no redraw as time passes and reads the same in a screenshot. A row of unknown time has no ending.

## Progress

- 2026-12-16: done. `test/unit/t1261-continue-written-last.test.ts`. In the browser (`out/t-pt17-ui-shots/t1261-*`): F5, dig designated while paused, F5 again at the same tick; before, Continue loaded the first save (no digging) and the two Load rows read the same; now it loads the second (36 tiles marked) and the rows end "saved 2026-12-16 10:27:02" and "… 10:27:00".
