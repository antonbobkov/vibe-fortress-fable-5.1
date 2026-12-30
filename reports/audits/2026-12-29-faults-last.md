# The last hunt for faults: the first screens, open lists, moods and the bestiary

**Date:** 2026-12-29 · **Branch:** t-hunt-last · **Base:** t-batch-next 05117c71e · **Read:** what the four other hunts of the day (the [halls](2026-12-29-faults-halls.md), the [fights](2026-12-29-faults-fights.md), the [look](2026-12-29-faults-look.md), the [rest](2026-12-29-faults-rest.md)) named as not reached, and the screens round the game: the main menu, a new world, the embark, saves, settings, the end of a hall.

## What was found and mended

Each has a test that fails without the mend. **Brought in** is by `git blame`: "older" is before 12-21, "the week" is 12-21 to 12-28.

### Saves and the first screens

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 1 | A second hall begun in the same sitting counted as saved when the first had been: the main menu left it without a question, or named the first hall's save. A slow save of the first that ended late did the same | **high**: a hall can be lost | older (2026-09-28) |
| 2 | `F5` while looking at a hall that had ended wrote a save of it that plays on, and `Continue` then opened it | medium | older (2026-09-19) |
| 3 | Two halls of one name: the second to end wrote its chronicle and its last save over the first's | medium: a chronicle is lost | older (2026-09-28) |
| 4 | `Continue` on the main menu named a save that had just been deleted, or not the one just brought in | small | older (2026-10-07) |
| 5 | A save that could not be opened: `Continue` did nothing, and said nothing | small | older (2026-10-06) |
| 6 | `Load`, `Legends` and `F9`, pressed twice quickly, opened twice and had to be closed twice | small | older |
| 7 | After a delete on the Load screen the cursor jumped back to the first save, where the next `x` asks about another | small | older (2026-09-19) |
| 8 | A new size chosen after a world was made: `Enter` went on with the world of the old size | small | older (2026-09-18) |
| 9 | The world map did not name a hall that had ended there in the same sitting | small | older (2026-11-21) |
| 10 | The chronicle's last words could be about a hound that died with the last dwarf | small | older (2026-11-25) |
| 11 | The tutorial's step on labors was done when a newcomer came or somebody died | small | older (2026-10-24) |

### Lists left open while time runs

A list kept the number of its row and not whom the row was. When somebody above the cursor died, came or was renamed, the cursor stood on the neighbour, and `Enter` did the thing to him.

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 12 | The wrong dwarf added to a squad, taken out of it or made its leader; the wrong owner of a bedroom or a coffin; the wrong apprentice; the wrong lever linked; a workshop kept for the wrong worker | medium | older (2026-10-05 to 11-26) |
| 13 | The same for who bears an artifact and whose name goes on a slab | medium | the week (12-23, 12-24) |
| 14 | A title or a squad chosen for a dwarf who died meanwhile went to the dwarf below him | medium | older (2026-10-05) |
| 15 | A name typed for an animal went to another when the first was gone; the choice of a trainer stayed open over it | small | older (2026-09-23) |
| 16 | A workshop in hand, about to be placed, turned into another when a study was worked out: a mason's became a kitchen | medium | older (the list hides what is not known since 2026-11-24) |

### Moods and talk

| # | What a player saw | How bad | Brought in |
|---|---|---|---|
| 17 | A dwarf with a serious wound thought "I was hurt."; one with a grievous wound, the worst, did not | small | older (2026-09-23) |
| 18 | Dwarves sat down and talked with one who lay senseless, and made friends of him | small | older (2026-10-10) |
| 19 | "We went for short sword. We have it.", and "Wulf are answered for." | words | the week (12-23, 12-25) |

Tests: [menus](../../test/unit/ui/t-hunt-last-menus.test.ts) (1 to 10), [the tutorial](../../test/unit/ui/t439-tutorial.test.ts) (11), [lists](../../test/unit/ui/t-hunt-last-pickers.test.ts) (12 to 16), [the wound](../../test/unit/morale/t-hunt-last-wounded.test.ts) (17), [talks](../../test/unit/dwarves/t-hunt-last-talks.test.ts) (18), [words](../../test/unit/morale/t-hunt-last-words.test.ts) (19).

## Found and filed

- [T-1869-a-great-digging](../../docs/archive/tasks/T-1869-a-great-digging.md): the thought "We finished a great digging." is in the rules and can never come. It would lift moods, so it wants a look first.
- [T-1870-asked-before-it-is-lost](../../docs/work/T-1870-asked-before-it-is-lost.md): closing the browser tab asks nothing, however much is unsaved; and one key in Settings sets back the player's own keys too. For the owner to say.

## What changes a whole hall

Nothing here was measured over years.

- **17**: every hall with a grievous wound: 4 points of mood less for the one hurt, fading over some days.
- **18**: every hall where somebody lies senseless in a bed near the others: fewer talks with him, more with those awake.
- **19**: only the words of a thought, but they are kept in the save.
- The others are of the screens and change no world.

## How it was looked for

- Reading, each rule in `docs/` beside its code.
- A browser driven as a player would, at 1920 × 1080: the main menu, a new world and embark with keys pressed too early and twice, the settings and the keys, saves brought in, a hall of Year 11 renamed, retired and read again, the tutorial skipped through to its end.
- A hall of Year 12 with keys and clicks at random while time ran: some 2,000 of them over five weeks. No error and no broken text.
- Every thought's condition held against what its event says; every event that is waited for against who sends it. This found the great digging.

## Read and found sound

- **Dwarves:** mourning, the lingering dead, the second act, ties, habits, the clocks of inspiration; what a dwarf does next.
- **Animals:** the pale hart, lost nerve, the bestiary.
- **Moods:** the rest of the thoughts.
- **Items:** how they are made, split, joined, put away and destroyed; the counts; the search; graves' goods, powder, compost.
- **Rooms:** their worth, their owners and the hearth hall.
- **Screens:** the embark and its testing page, loadouts, the labor manager, the hints, the quiet weeks' lines, the tutorial; the panels for jobs, sorties, the depot, gear, stocks, pastures and stockpiles.

## Suspected and dropped

From the four other reports:

- The Send screen's `[+]` with four animals chosen: it says why it does nothing.
- An animal whose slaughter mark is taken off has no pasture: it is given one again.
- "Stone-fall trap has slain": the name has its article while the trap stands. Not seen otherwise.
- "A fine fine meal": mended today by T-1864.
- An attune job that waits for a dwarf abroad: it is taken when he is home, and holds nothing up.
- The calming draughts forgotten by a save: only for a save made just as a day turns, and only for that day.
- An inspired work of one abroad keeps its bench: by the rule that work begun is finished.

## Seen, and not proven

- A dwarf who has lost both arms still feeds himself. 17 says that he cannot.
- A masterwork meal that is eaten, or a masterwork door that is built in, gives its maker the thought of a masterwork lost (known from T-1818; it is balance).
- A dwarf whose own bedroom has lost its bed keeps the room and is given no other. It is as the rule is written (14 § Ownership), and the room's page says that a bed is missing.
- The Legends list does not scroll past some 72 halls.
- On the embark screen a click still acts while it asks "Replace your changes?".
- A click on another dwarf while a name is typed drops the name.
- Two halls in the same season of the same year share the place of an autosave: the younger's takes the older's. The older's would go within the year in any case.
- The artifacts tab and the squads' list keep the number of a row, not the thing. Nothing is done to the wrong one there but a look.

## Not reached

- **No paired measurement of whole halls**, as said above.
- The graphics of these screens were looked at only where a mend touched them.
