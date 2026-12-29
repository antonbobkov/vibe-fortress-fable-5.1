# Faults in the week's code: work, life and the screens

**Date:** 2026-12-29 · **Branch:** t-hunt-halls · **Base:** t-batch-next 597c7e29c · **Read:** what changed since 5b59b533f in `src/ui`, `src/app`, `src/content` and the systems for work and life. Fights, raids, monsters and wounds are another report's.

## What was found and mended

**Brought in** says whether the fault came with the code of 12-21 to 12-28. "Older" was checked: the new test was run on the code of 12-21 (5b59b533f), and it fails there too, or the faulty lines stand there.

| # | What a player saw | Mended | Brought in |
|---|---|---|---|
| 1 | In a hall of more than 30 the harvest evening never ended: past midnight the hall was asked about midwinter, and the fire outside burned for ever | The evening ends first ([test](../../test/unit/dwarves/t-harvest-evening.test.ts)) | the week |
| 2 | A trade left to a better hand: when its last good hand died on a raid nobody took it up, and one who was only away counted as gone | Those abroad are counted, dead or alive ([test](../../test/unit/jobs/t1844-trades-left.test.ts)) | the week |
| 3 | A second fortress, or an earlier save, on the same screen: lines told "once" or "once a day" were not told, rooms could not be laid where the last game had them, and dwarves stood marked | The screen starts afresh ([test](../../test/unit/ui/t-next-fortress.test.ts)) | both: the log's memory is older, the week added more of it, and the rooms |
| 4 | A hunter whose quarry stood where nobody can walk stood still for days | He goes as near as he can, and gives it up for a day when he has no shot ([test](../../test/unit/foraging/t-hunt-cut-off-quarry.test.ts)) | older |
| 5 | One rotten turnip in a barrel: the barrel, or the good food in it, was carried off its stockpile and back | They stay ([test](../../test/unit/items/t-one-rotten-in-the-barrel.test.ts)) | older |
| 6 | A hospital's bucket was carried some twenty times a day for good (307 hauls in 14 days of play-test 51) | It stands on the hospital's floor ([test](../../test/unit/items/t-hospital-bucket.test.ts)) | older |
| 7 | The send screen's third hand had keys that did nothing | It says that two are the most ([test](../../test/unit/sorties/t1653-send.test.ts)) | the week |
| 8 | A load while trading opened the trade of the game before; Stocks and Build showed its counts | All three start afresh ([test](../../test/unit/ui/t-load-in-a-session.test.ts)) | older |
| 9 | An artifact whose only strongroom is locked away had its haul dropped and made again each hour (240 jobs in ten days of play-test 43) | The haul stays and waits for the way ([test](../../test/unit/items/t1542-strongroom-draws.test.ts)) | the week |
| 10 | A dwarf who had lost both arms or both legs kept the hall's only axe for good, and the Jobs panel called him free | He puts it down, and the panel says that he works no more ([test](../../test/unit/jobs/t-maimed-worker.test.ts)) | older |
| 11 | The Jobs panel said "3 more urgent jobs come first" of a job whose way was walled off (up to 245 days), and of hunts whose hunters all hold a soldier's spear | It says that nobody can reach it, or what they hold ([test](../../test/unit/ui/t-job-wait-true-reason.test.ts)) | older |
| 12 | A chair, bed or workshop on a built floor over a drop stayed on open air when the floor was taken away or fell | It comes down with the floor, whole; the hearth alone stays ([test](../../test/unit/buildings/t-floor-out-from-under.test.ts)) | the week |
| 13 | When several dead stayed on one evening the log counted them out of order: "That makes 3", "2 by now", then the first | They are counted as they are told ([test](../../test/unit/ui/t-lingerers-of-one-evening.test.ts)) | the week |
| 14 | "A creature hits a goblin warrior: 2 blunt." when a weapon trap struck | "A weapon trap hits a goblin warrior" ([test](../../test/unit/ui/t279-announcement-text.test.ts)) | older |
| 15 | A bolt, an arrow or bat guano that came down over a tree or a boulder lay on top of it, out of reach for good, and hauling made a job of it each day (23 of the 76 saves have some) | It lies beside the tree, and in old saves comes down within a day ([test](../../test/unit/items/t-caught-in-a-tree.test.ts)) | older |
| 16 | A dwarf who had lost both legs starved beside full stores: once his wounds had closed he was a patient no more, could take no step, and nobody fed him | He stays a patient, is carried to a bed and fed there ([test](../../test/unit/health/t-bedridden.test.ts)) | older (September) |
| 17 | Meat that had gone rotten beside the smokehouse came out of it as good meat | It is let go, and other meat is fetched ([test](../../test/unit/jobs/t-rotted-at-the-bench.test.ts)) | older |
| 18 | A worker who lost his second arm or leg at work kept the job for good: a medic stood over his patient with the needle, hungry and thirsty, and the wound waited | He gives the job back at once ([test](../../test/unit/jobs/t-maimed-worker.test.ts)) | older |
| 19 | A stockpile and an empty barrel both shut in behind a wall: a haul nobody could take, dropped and made again each hour (25 a day) | No haul until there is a way ([test](../../test/unit/items/t1830-one-empty-barrel.test.ts)) | the week |
| 20 | A large new stockpile in an old hall made the game crawl: play-test 63's hall went from 9 to 427 ms a tick once 1,650 hauls stood open (9 to 16 ms now) | A full stockpile is read once a turn, not once for each thing that waits ([test](../../test/unit/items/t915-haul-turns.test.ts)) | older (12-07) |
| 21 | A floor to be smoothed under a locked door: "whoever set out found no way. They will try again." Nobody had set out | "The door at ... is locked. Unlock it to open the way." ([test](../../test/unit/ui/no-way.test.ts)) | the week |

**What the week of light testing cost, in this half:** of 21 faults, 8 came with the week's code (1, 2, 7, 9, 12, 13, 19, 21), 12 are older, and one is some of both (3). Of the week's eight, three touch play (1, 2, 12), and the others are words, keys or needless work. None of them loses a game or a save. The two worst, the dwarf who starves (16) and the game that crawls (20), are older. The older ones had passed the full tests of their day: they were found by reading, by random play and by watching the play-test saves, not by a test left out.

Random play's checker was wrong twice too: it called a dwarf on his day off, and one without arms, idle beside work.

## How it was looked for

- Reading, in the order below.
- The 76 saves of play-tests 37 to 62: scanned for jobs that wait for days and what the Jobs panel says of them, for things carried to and fro, and for those who cannot work; watched for 12 to 14 days each for what a player would see; and every kind of log line in them, about 650, read.
- About 50 of the saves played for a day beside a load of themselves: every one came out the same.
- Random play on GitHub with new seeds: 126 halls of a player who tries every command for days on end, 48 of the wider play of commands, and two runs of the screens. What was not clean is mends 10, 16 to 19 and 21, a false alarm of the checker, or sound.

## The order of reading

Four reviews of 12-26 read the code up to 812429159 (2026-12-26 20:00). What came after has been read by nobody but its author, so it goes first: 203 files, 12,300 lines.

1. **New since 12-26, with state that is saved or jobs that can loop:** `jobs/board.ts` (930 lines), `items/hauling.ts` and `stockpiles.ts` (one empty barrel), `dwarves/harvest.ts` and `midwinter.ts`, `jobs/trades.ts`, `embark/trades.ts`, `immigration/*` (trades, the way in, old visitors), `workshops/operate.ts` (a bench keeps its hand) and `hospital-orders.ts`, `foraging` (who hunts what), `dwarves/brain.ts`, `activities.ts` and `foe-ground.ts`, `threats/web-chore.ts`, `threats/keep-out.ts`, `terrain/ore-signs.ts` and `far-shore.ts`.
2. **New since 12-26, on the screen, with a memory of its own:** `ui/quiet-days.ts`, `persons.ts`, `voices.ts`, `announcements.ts`, `messages.ts`, `way-home.ts`, `dig-ways.ts`, `harvest-lines.ts`, `great-moments.ts`, `other-beds.ts`, `goods-asked.ts`, `fine-stone.ts`, `screens/fortress.ts` (the strip), `panels/zones.ts`, `threats.ts`, `units.ts`, `animals.ts`, `orders.ts`, `designate.ts`.
3. **The removal of the visitors:** strings, thoughts, sounds, events, states, old saves.
4. **Up to 12-26, where one feature meets another:** `dwarves/inspiration.ts` and `items/artifacts.ts`, `lingering.ts`, `mourning.ts`, `trade`, `animals/forage.ts`, `works.ts`, `fliers.ts`, `herd.ts`, `buildings/burial.ts`, `pyre.ts`, `room-plans.ts`, the raid screens, the new-game screens, `platform/audio.ts`.

## Read and found sound

- **The removal of the visitors.** No string, thought, sound, event or job is left without its other half; two comments and one sentence of a document still spoke of them, and are mended. The rows for "a guest" in old saves are kept on purpose, so that those saves load.
- **All tables:** every thought's event is told and has its case, every sound's event exists, and none of the 6,650 interface strings lacks a value, stands unused or is missing.
- **Work:** the job board's week, hauling, stockpiles, turns and kept materials at the workshops, hospital and tomb orders, melting, farm plots and fertilizer, forage and herds.
- **Life:** inspiration and artifacts, wishes, midwinter, mourning, burial and pyres, those who linger, habits, embers and the moving hearth, way home, trade, arrivals and their trades, embark.
- **The world:** magma and falls, freezing, barrows, the grove, caverns' ways in, balconies.
- **Screens:** new game, muster, send, tale, world map, load, rooms, message strip, quiet days, sounds.
- **"Out of reach" in the play-test saves** is true in every case. The tile of seed 7009 that was "out of reach with a free tile beside it" is one shut in on all sides, and so is one left unsmoothed for a year in play-tests 60 and 61.
- **Sleeping on the floor** in the saves had a reason each time: beds outside the hall under the Hearth alert, no free bed, on duty, or passed out. In two of some 160 nights a bed was freed in the very moment he lay down.
- **The Threats panel** names only the monsters that are in view, and the cavern's row counts them all, so the two may differ. That is as documented.
- **The world's making:** barrows, the mere, vaults, cavern lakes, fauna, the artifact tables, ore signs, travel.

## Why nobody clears the litter in play-test 63's hall

Because there is nowhere to put it. Every stockpile that takes it is full: 3,917 things wait for room in Spring of Year 11, 4,934 a year later. Nothing is forbidden, and no haul is dropped. Given 800 more tiles the same hall has 1.5 idle dwarves instead of about 40. The game tells of a full stockpile in one line of the log and never says how much waits. Written up with the numbers, for the owner's pick: [T-1864-full-stockpiles-idle-hands](../../docs/work/T-1864-full-stockpiles-idle-hands.md); and beside it [T-1865-rotten-barrels-on-the-refuse-pile](../../docs/archive/tasks/T-1865-rotten-barrels-on-the-refuse-pile.md). Trying it out is what found fault 20.

## Seen, and not proven

- With a stretch of map selected, Esc once more changes nothing to be seen (seeds 9302 and 9323): one press more at the most.
- Wild animals arrive on map-edge tiles that are cut off from the rest of the map (`edgeSpawnTiles` asks nothing of the way). To leave those tiles out would change which animals come, so it is only proposed.
- With four animals already chosen, the send screen's [+] for a second kind does nothing and says nothing.
- A dwarf without both arms feeds himself, where the health document says that he cannot eat unaided.
- "Made a fine fine meal": the word for the quality stands before a dish that is called "fine meal".
- "Stone-fall trap has slain ..." has no article.
- A sapling that grows up over a thing lying there keeps it until the tree is felled (one arrow in 76 saves).

## Not reached

- **No paired measurement of whole halls.** Mends 1, 2, 4, 5, 6, 9, 10, 12 and 15 to 20 change what a hall does. All measuring places were taken, so what they do to deaths, moods and wealth over years is not known.
- The week's new graphics were not read line by line.
- The Windows build and a real browser beyond the end-to-end tests.
