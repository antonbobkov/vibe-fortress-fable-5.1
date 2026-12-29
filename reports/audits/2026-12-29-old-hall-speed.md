# Old halls: where the game hitches

A hall of ten years runs at nearly full speed on average, but it stands still for a moment now and then. This
report lists the worst of those moments, and what was done about them.

## How it was measured

- **The ticks.** `test/perf/slow-ticks.ts year <save> 134400 2` plays a save for a whole year, twice, and keeps the
  quicker time of each tick, so that the machine's own hiccups fall out. It tells the ticks apart by the clock (a
  season's turn, a day's, an hour's, the tick after an hour) and by the part of the game that took the time. Run on
  GitHub (run 52585509438), on the code before any mend.
- **The picture.** The built game in Chrome, 1920 by 1080, speed 4, over the turn of a season: the longest time between
  two frames. Run on the owner's desktop, which is quicker than GitHub's machines.
- **The halls**, copies of play-test saves: `s29` (play-test 61, Year 5, 46 dwarves), `a00` (63, Year 10, 96 dwarves),
  `s17` (63, Year 11, 105 dwarves), `s32` (63, Year 12).

At speed 4 a tick has 12.5 ms, and a frame is late after 16.

## The worst ten kinds of hitch, before

Milliseconds of one tick on GitHub's machine, unless it says otherwise.

| | What happens | How often in a year | Cost |
|---|---|---|---|
| 1 | A new season is saved: the whole hall is written twice (the snapshot and the autosave), packed on the page's own thread | 4 | 533 to 593 ms in one frame (desktop) |
| 2 | A large new stockpile in a full hall | about 100 in `s17`, over a month | 80 to 358 ms |
| 3 | A caravan leaves with its goods | 1 to 3 | 27 to 166 ms |
| 4 | The first hour after a save is opened | each time | 35 to 83 ms |
| 5 | The day after a season's turn: the Thane chooses a wish | 4 | 39 to 109 ms, of which the wish 27 to 81 |
| 6 | A caravan comes: guards and beasts enter, and the ways on the map are joined anew | 1 to 3 | 28 to 59 ms |
| 7 | A caravan stands at the depot: the envoys look for what the hall can give | 1 to 3 | 18 to 75 ms |
| 8 | The hour's tick, where a cavern is kept out of | 2,688 | 25 to 29 ms (`s32`, desktop) |
| 9 | The season's own tick | 4 | 16 to 40 ms |
| 10 | The tick after an hour, when the dwarves, the beasts and the moods think | 2,688 | median 8 to 20 ms, the worst hundredth 17 to 40 |

A hall of Year 5 has the same list, but nothing in it over 30 ms except the save.

Number 2 is mended elsewhere (the halls' fault hunt of the same day), and is not touched here.

## Before and after

One year in each hall, old code and new in the same run on GitHub (run 52607057053), the quicker of two passes. Number 2
was already mended in both. **The world's hash after the whole year is the same in all four halls.** The first day after
a save is opened is left out of the table.

| Longest tick, ms | Year 10 (`a00`) | Year 11 (`s17`) | Year 12 (`s32`) |
|---|---|---|---|
| A caravan leaves | 80 → 29 | 98 → 40 | 110 → 53 |
| A caravan stands at the depot | 46 → 24 | 44 → 22 | 65 → 49 |
| A caravan comes | 49 → 40 | 47 → 41 | 58 → 54 |
| A new day | 64 → 34 | 72 → 47 | 86 → 49 |
| of it, the Thane's wish | 53 → 23 | 39 → 18 | 68 → 35 |
| The season's own tick | 38 → 43 | 40 → 35 | 54 → 44 |
| The hour's tick, middle case | 7.1 → 5.6 | 8.1 → 6.5 | 10.6 → 8.4 |
| The hour's tick, worst hundredth | 15 → 11 | 21 → 17 | 26 → 19 |
| **Ticks over 30 ms in the year** | 29 → 17 | 40 → 18 | 167 → 62 |
| **Ticks over 20 ms in the year** | 147 → 114 | 259 → 138 | 1,174 → 504 |

The unloading at the depot was mended after that year was run. The finished code was held against the old once more, for 56,000
ticks (46 days; run 52623395212), and **the hash is the same in all four halls** again. A caravan at the depot then took
35 → 19 ms in `a00` and 52 → 34 in `s32`; in `s17` it is no longer among the ticks listed. The costliest leaving seen, in `s32`,
went from 201 to 68.

In the hall of Year 5 seven ticks of the year were over 20 ms, and none is now.

The season's tick of `a00` is not better: that year a raid also chose its aim on the same tick, which took 23 ms in one
measurement and 30 in the other. The rest of that tick is no slower.

The save of a new season (number 1) is measured in the browser on the desktop: the longest frame went from **593 to
149 ms** in `s32`. The save itself is the same, byte for byte.

## What was mended

- **The save** is written in small steps between frames, not all at once.
- **A caravan's goods** (some two thousand) go into the depot, and away again, as one: each had made the game write or
  look through a whole list anew.
- **The Thane's wish** looks at the stock and the skills once, not once for each wish it thinks of.
- **The hour's tick:** the ways up out of a kept-out cavern are looked for only as far as needed, and shared.
- **Thirst in a raid:** a dwarf who looks for a way round the foe to the one drink there is stops as soon as he has it, and
  the next one uses what the first found.
- Smaller: envoys at the depot, newcomers' way in, rain over water, the far shore, the rooms, the burial list.

Each has a test that counts the work done and fails when the mend is taken out (`t1862-old-halls.test.ts`,
`t1862-save-in-steps.test.ts`).

## What is left, and why

- **The Thane's wish:** 18 to 35 ms on GitHub, some 15 on the desktop, four times a year. It is spread over many small questions.
- **A caravan that leaves:** two thousand things are destroyed in one tick. To spread that over ticks would change the world.
- **A caravan that comes:** the map's ways are joined anew (14 ms) in the same tick as its goods are made.
- **A raid that chooses its aim:** two walks over the map, 10 to 15 ms each, once or twice a year. To leave one out would change
  what the game draws by lot.
- **The first moments after a save is opened:** 55 to 77 ms, once, while what the game remembers is built again.
- **The tick after an hour:** middle case 12 to 16 ms in the three old halls, hardly changed. It is the thinking of a
  hundred dwarves and their beasts, with no one part that stands out.

So the aim of under 20 ms for every single part is met for most, but not on GitHub's slower machines for the wish and for
a caravan that unloads or leaves in the oldest hall (26 and 35 ms).

## Two lost caravans in the yard

Nothing that they left behind stands out (save `s24-su17`). The middle tick there is 7.5 ms on the desktop, before and after; the
mean went from 8.7 to 8.4. What is left is the ordinary work on ten thousand things, and thirst round the foe.

## Does a save keep what nobody needs?

Hardly. A save of Years 10 to 12 is about 1 MB:

- 400 to 470 KB are the tales of raids. Only the last twelve with a fight are kept, so this has reached its height; it is why
  saves are a sixth larger than on 12-21.
- 160 KB never change: the map of the world, and where the magma rises.
- The rest is what the hall has: its things went from 6,400 to 10,000.
- What is kept of the dead for nothing is 3 KB, in three small tables. To drop it would change the world's hash, so it stays.

## Not checked

- The browser was timed on one save, one season's turn before and after.
- No whole year was played on the very last code, only 46 days.
