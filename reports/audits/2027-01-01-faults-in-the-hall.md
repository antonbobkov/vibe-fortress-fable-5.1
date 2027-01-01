# A hunt for faults where the new rules for the peaceful hall meet

**Date:** 2027-01-01 · **Branch:** t-faults-hall · **Base:** 4597f82d0 · **Read:** what changed since 2026-12-29 under `src/systems/buildings`, `jobs`, `workshops`, `trade`, `dwarves` and `items`, `src/app` and `src/ui`, with the specs it changed.

## What was found and mended

Each has a test that fails without the mend.

| # | What a player saw | How bad |
|---|---|---|
| 1 | A plain bedroom door took the fine iron door the gate was waiting for. "Door placed: iron", and the gate waited for an iron door again | medium |
| 2 | The same where the named table waits for a tree on its site to be felled: another table took the iron one in the meantime | medium |
| 3 | A study stood at "vials go to Keen weapon first" for good, while the weapon's gem lay walled off and the weapon could not be made | medium |
| 4 | `Ctrl+Z` on a box drawn over other marks (ramps over a dig, or the same dig at another priority) left a hole: the marks that were there before were lost | medium |
| 5 | `Ctrl+Z` on a stockpile made smaller said "Stockpile #1 is back to 16 tiles" and nothing happened, when another stockpile lay on some of them. Now it takes back those that are free and says how many are not | medium |
| 6 | The one door in stock was the gate's. The tool said only "Door placed" and offered no order for a second. It says now "1 door in stock, 1 ordered by name elsewhere: 1 will wait" | small |
| 7 | "ordered by name elsewhere", when the piece lay out of reach | small: wrong reason |
| 8 | "waiting: 1 iron door - order at a carpenter's workshop, a forge or a mason's workshop". Only a forge makes one | small: untrue |
| 9 | The Thane's wish was told as granted twice, when a second piece came while the first was being carried | small |
| 10 | The trade screen said the caravan leaves soon, under a title that said it stays until the danger is over | small: untrue |
| 11 | Military: "kill: a bear (2 stay at the post)" while the two ran at the bear. It counts now only those who stay | small: untrue (the running is filed below) |
| 12 | The page of a floodgate says "then shut it" and did not say whether it was open. It says now "Granite · built · open" | small |

Tests: [where the rules meet](../../test/unit/ui/hall-rules-that-meet.test.ts) (1 to 9), [the trade screen's title](../../test/unit/ui/t1372-trade-title-days-left.test.ts) (10), [a squad that goes by itself](../../test/unit/combat/beast-aid-meets.test.ts) (11), [the floodgate](../../test/unit/ui/t1927-water-through-a-door.test.ts) (12).

## True, and filed

- **13. Two who should keep the post run at the bear they see.** They have no armor, so they are to stay behind, but on *pursue* a soldier goes for any foe in sight. `docs/work/T-1938-unarmored-chase-the-bear.md`. It changes who fights, so it wants the arenas.

## True by the letter, and left

- A sanctum that may use the last glowcap does not count what a second sanctum with a floor has called for and not yet fetched. Nobody would notice.
- The hint about rooms, held back during a fight, can show the numbers of the day before.
- After No to the question `Ctrl+Z` asks, that deed is off the list and cannot be taken back any more.
- Two boxes drawn in the same moment while the game runs: the second may not know the marks of the first.

## Looked at and sound

Played in a test or a scripted world:

- **`Ctrl+Z`** with a dwarf bringing the table: he lays it down and it is free again. Over a tree: the tool's own chop mark goes, one the player had set stays.
- **Doors** do not stack, and a wall on a built floor leaves nothing to take back.
- **Save and load** at eight moments from 1 to 700 ticks into builds by name, of any material and with a tree on the site; into a weapon and a study at one runeforge; into a Hearth alert with forbidden tiles: the same world by hash as without.
- **A feast called, offers, and the season**, saved every 300 ticks through 24 rounds: no difference.
- **Work**: a calm hall with haulers does its 28 jobs; under the Hearth alert everybody is in the shelter.
- **Two sanctums** and the glowcap floor.

By reading only: the hints held back for the lesson; the undo list cleared on load, on a new game and on leaving; rooms taken back; the words on feasts, waves and the cap; the wave after a feast; clicks on the depot, traps and floodgates with goods on them (they have tests); the numbers of the Bedrooms tool.

## On the screen

At 1920 × 1080, in graphics and in ASCII, in a scripted hall: the squad's page with the bear and with archers alone, Threats after a siege, "On the way to it", "ordered by name elsewhere", the iron and the stone door, a trap and an open floodgate with goods on them, and the stairs that end over open air. Nothing is cut off or overlaps. 11 and 12 above were found there, and so was a line of my own: the tool said "0 tables in stock" under "1 table (1)" (6).

## Seen, and not proven to be faults

- A dwarf cut off from food and drink by forbidden tiles sets out for a drink about every 50 ticks and gives up after 3. This belongs to `t-path-faults`.
- A wall refused on a built floor seemed to say nothing in the status row. Not followed up.

## Not checked

- The line "Stockpile #1 is back to 14 tiles. 2 more are no longer free." and the trade screen's new line were read in tests, not seen on a screen.
- Midwinter's feast was not offered in the probe. Its save has a test of its own.
- Far lanes, and a study in other wood or stone, beyond reading.
- Real long games: every world here was scripted and small.
- No sweep was run. Two mends touch the simulation (2 and 3). The gate's hash tests and goldens did not change, but no nine-year halls were compared.
