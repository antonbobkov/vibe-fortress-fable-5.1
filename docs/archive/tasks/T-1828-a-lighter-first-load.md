# T-1828 The first load is at its limit

**Closed:** 2026-12-27.

**Source:** the hand-back of t-what-the-hall-knows, 2026-12-27. **Status:** built (branch t-first-load).

The page's first load is 304 KB packed, and the build stops at 305.8. Each branch that adds words to `src/ui/strings.ts` may be the one that trips it.

## Ideas

1. Words that only a running game needs load with the game, not with the title page: `src/ui/quiet-lines.ts` shows how it is done for the quiet weeks' lines.
2. Look at what else the first load holds that the title page does not use.

## Done when

The first load has 40 KB or more to spare, nothing is seen later or without its words, and the build says what each part weighs.

## Built

- What the first load held, zipped: the interface's words (`ui/strings.ts`) 118.6 KB, the font 71, the content tables some 49 (28 of them `strings.json`), the keymap's code 10, all other code some 55. The menu, the line under it and the intros draw 20 of the 6,711 words and 14 rows of `strings.json`.
- Now: 304 KB to 158 KB. The words of the front are in `ui/strings-first.ts` and `content/firstStrings.json` (written by the export); `ui/strings.ts` and `strings.json` come with the game. The game's own file grew by as much, so the whole way into the game is as long as before.
- The rule and its check: content-pipeline.md § Strings; `strings:check` names a word on the wrong side, and the way a file of the game's words is reached.
- The limit is 200 KB (`FIRST_LOAD_MAX_KB`), 42 above what it weighs; the build prints the weight by part and the room left.
- On a slow line, new visitor, 1920x1080, production build (before / after): 1.6 Mbit/s with 150 ms, title page 2.7 / 1.7 s, New world open 10.4 / 10.3 s; 0.4 Mbit/s with 400 ms, title page 8.0 / 5.0 s, New world open 39.1 / 39.1 s. The menu, the menu after a choice and the first screen of the game are the same to the byte.
- What is left in it, should it ever need more room: the deep intro's art 9.6 KB, the keymap 14.4 KB.
