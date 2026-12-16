# T-1261 — Continue loads the older of two saves made at the same game tick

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
