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
| 3 | A caravan leaves with its goods | 1 to 3 | 27 to 122 ms |
| 4 | The first hour after a save is opened | each time | 35 to 70 ms |
| 5 | The day after a season's turn: the Thane chooses a wish | 4 | 39 to 63 ms, of which the wish 27 to 41 |
| 6 | A caravan comes: guards and beasts enter, and the ways on the map are joined anew | 1 to 3 | 28 to 45 ms |
| 7 | A caravan stands at the depot: the envoys look for what the hall can give | 1 to 3 | 18 to 42 ms |
| 8 | The hour's tick, where a cavern is kept out of | 2,688 | 25 to 29 ms (`s32`, desktop) |
| 9 | The season's own tick | 4 | 16 to 38 ms |
| 10 | The tick after an hour, when the dwarves, the beasts and the moods think | 2,688 | median 8 to 11 ms, the worst hundredth 17 to 33 |

A hall of Year 5 has the same list, but nothing in it over 30 ms except the save.

Number 2 is mended elsewhere (the halls' fault hunt of the same day), and is not touched here.
