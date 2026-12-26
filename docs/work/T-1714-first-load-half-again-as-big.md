# T-1714 — The first load of the page has grown by half in four days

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
