# T-1714 — The first load of the page has grown by half in four days

**Closed:** 2026-12-26.

**Source:** speed audit of 2026-12-26 · **Severity:** low on a fast line, medium on a slow one · **Size:** M (how the script is cut) · **Needs:** nothing · **Status:** open

## What was seen

What the browser fetches before the first picture, the release build, zipped:

| | 12-22 (481e28975) | 12-26 (e47b2873e) |
|---|---|---|
| the main script | 890 KB | 1,339 KB |
| the graphics part | 195 KB | 216 KB |
| the font | 70 KB | 70 KB |
| all, in graphics | 1,156 KB | 1,626 KB |
| cold start to the main menu, graphics | 2.2 s | 2.6 s |
| cold start to the main menu, glyphs | 0.33 s | 0.44 s |

The times are from a disk beside the browser, so they are the reading and running of it alone. On a line of 1 MB a second the 470 KB are half a second more.

No one thing did it. Unzipped, the script grew by 1,440 KB: the texts of the screens 164, the content tables 162, raids 124 and their fights and pages some 100 more, panels 113, threats 103, dwarves 81, screens 62, animals 60. The main menu needs hardly any of it.

## What to do

- Cut the script where the player waits anyway: the main menu first, and the simulation, its panels and its content behind it, fetched while the menu is looked at. The graphics part is cut off so already (`src/app/graphics-slot.ts`).
- The raids' pages, the tale with its film and the far map are opened late or never: parts of their own.
- A size the build is held to, so that the next half is noticed as it comes.

## Done when

The main menu is up after no more than 900 KB zipped in graphics, nothing waits visibly when a world is made or a save is loaded, and a check fails when the first load grows by a tenth.

## What was done

The page is cut in two: the front (the main menu and the intro) and behind it the game and the art, asked for at once. What is chosen before they have come is done when they have ([architecture](../../01-architecture/architecture-overview.md)). A part that does not come is said on the menu, with a way on. Actions run 51936520341, medians of eight, both sides on one machine:

| | before | now |
|---|---|---|
| fetched before the main menu, zipped, in graphics | 1,637 KB | 277 KB |
| fetched in all | 1,637 KB | 1,655 KB |
| the menu up, graphics, from a disk | 2.7 s | 0.15 s |
| the menu up, graphics, 1 MB a second | 4.4 s | 0.47 s |
| the menu up, glyphs, from a disk | 0.47 s | 0.12 s |
| the game ready behind it, graphics, from a disk | 2.7 s | 3.0 s |
| the game ready behind it, graphics, 1 MB a second | 4.4 s | 3.8 s |

`FIRST_LOAD_KB` in `scripts/build-check.mjs` holds the size.

## Left

- **The raids' pages, the tale, its film and the far map stay in the game's part.** Together they are 58 KB zipped at most, a twentieth of what comes behind the menu and nothing of the first load, and four windows would have had to wait for a file.
- The art modules measured their figures as they were read in, which held the page for 0.9 s soon after the menu was up: a key pressed then was answered late. Mended the day after, below.

## The day after: the menu answers at once

The figures' sizes are kept in a table now, the game is set up in slices behind the menu, and the art is drawn once and kept ([architecture](../../01-architecture/architecture-overview.md) § The parts of the page, [graphical mode](../../01-architecture/graphical-mode.md) § Loading). Actions run 51955346889, both sides on one machine, medians; a stop is the longest task that held the page, and the browser counts none under 50 ms:

| | before | now |
|---|---|---|
| the menu up until the game is ready, graphics: longest stop | 866 ms (948 at most) | under 50 ms, nine of nine |
| the same, glyphs | 70 ms | under 50 ms |
| the game ready behind the menu, graphics | 2.7 s | 2.0 s |
| `F6` to graphics, the first time: longest stop | 2,146 ms | under 50 ms |
| `F6` to glyphs and back | 1,307 ms | 173 ms |
| `[n]`, the world map, the embark screen, `[l]` | under 50 ms | under 50 ms |
| `[g]`, a world made | 94 ms | 95 ms |
| embark, to the hall | 586 ms | 560 ms |
| a great hall opened from a save | 591 ms | 578 ms |

The last three are left. A word stands on the screen through the last two ("Preparing the site...", and new "Opening the hall..."), and nothing is there to answer. Of an embark's time two fifths go to the map, a quarter to its paths and its light, a third to the first picture; of a load's, half to the save and half to the first picture. Cutting them up would make neither shorter.

A release swapped under an open page was played through in Chromium and Firefox with two real builds, and so was a line that goes and comes back. Three things were mended: in Chromium the game never came once the line had been gone, since the browser keeps a script that failed; in a hall the advice to save first was cut off by the log strip; and under "a newer release" the other choices on the menu did nothing.
