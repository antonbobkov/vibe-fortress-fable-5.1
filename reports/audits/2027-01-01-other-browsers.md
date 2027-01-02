# The game in Firefox and Safari

**Date:** 2027-01-01 · **Branch:** `t-other-browsers`, from `t-batch-next` · **Promise measured against:** the latest two versions of Chrome, Edge, Firefox and Safari on the desktop ([tech-stack.md](../../docs/01-architecture/tech-stack.md)) · **Where:** GitHub's runners only, Linux and Mac

## In short

- **Firefox: the game works.** All 71 end-to-end tests pass, it looks the same, it has sound, and saves go back and forth. It needs about half as long again as Chrome for a tick and a frame.
- **Safari's engine (WebKit): the game works**, after the mends below. All 71 tests pass on Linux.
- **Safari itself (27.2, on GitHub's Mac): the game works** in what could be tried there: it starts, an old save plays to the same hashes as in Chrome, the drawn picture is the same, the sound runs, and it is its frames come as fast as Chrome's. Nobody has seen it on a screen, and nobody has sat at a Mac.
- **The same hall is now the same in all three.** Before, five of ten old saves went another way in Firefox and WebKit than in Chrome, within a day.

## What was wrong, and is mended

| What a player met | Where | Cause | Test |
|---|---|---|---|
| The same save played on differently from Chrome | Firefox, WebKit | `2 ** y` and `Math.hypot` differ from engine to engine in the last digit, and a dwarf's mood is made with the first. The game has its own power function now, equal to Node's to the last bit, so no golden changes; lint refuses the others | `power.test.ts`, `tooling.test.ts`, `same-game.spec.ts` |
| `Backspace` left the page, and the hall was gone | WebKit on a Mac | The key goes back a page there. The game uses it in panels and names | `platform.test.ts` |
| `/` and `'` opened the browser's search, which then had the keyboard | Firefox | The page did not keep them | `platform.test.ts` |
| Shift + wheel always moved the map up | WebKit | The engine turns the wheel sideways when Shift is held | `platform.test.ts` |
| After the connection dropped while the game loaded, it never came, even when the page was loaded again | WebKit | The engine keeps a script as failed when a `modulepreload` link to it failed. The build writes none now | `parts-of-the-page.spec.ts` in WebKit, `tooling.test.ts`, `t1714-front.test.ts` |

| The game did not start, with "The object is in an invalid state" on a black page | Safari on GitHub's Mac | Safari could read back no canvas there that its graphics process had drawn, not one of 16 x 16 pixels. I take that for the virtual machine's fault, not every Mac's. The game read one at the start, for the shapes of the letters; it now asks for a canvas that is there to be read | `glyph-masks-read.test.ts`, `safari.spec.ts` |

The price of the `modulepreload` mend: one file of 118 KB (before zipping) is asked for a moment later than before.

Two tests were at fault and not the game: `boot-dist` asked for the font just after a Playwright screenshot, at which WebKit forgets it until it is next used; my first set-up had another window size than `full-year` is played for. In my own tests Chromium now and then reported no file picker: Playwright has to be listening for it beforehand.

## The same game

Hash compared every 50 ticks: eleven old saves (three for five days, the others for one), a new world, and a hall founded in it for five days.

| | Firefox | WebKit |
|---|---|---|
| Before, Linux | 5 of 10 saves part (first at tick 400 to 3,300); one timed out | the same 5, at the same ticks |
| After, Linux | never | never |
| After, Mac (Apple chip) | never | never; nor in Safari itself, one save for two days |

A hall saved in each of the three, opened in each, and played on for a day: nine of nine the same hash, on Linux and on the Mac. The difference came and went: of six saves written at the end by the three engines, all held the same hall. I take it for the last digit of a dwarf's mood, from the code; the mend, which touches that and distances, ended it. Chromium's own hash at the end of a day changed with the mend for `2026-12-29-siege-and-caravan`, and is now the one Node always gave.

## How it looks

Main menu, world, embark, new hall, a great hall under siege (near and far), night, noon and the seven main panels, in graphics and in glyphs, at 1920 x 1080; the halls also at 1.25 and 2 pixels to the pixel.

- Glyphs: the same picture, pixel for pixel, in all three.
- Graphics: at most 9 of 255 apart in a color, and 2 or 3 in most scenes. No eye sees that. Edges are sharp at every zoom.

Side by side: `out/t-other-browsers-shots/` in the main checkout (not in git).

## Time

ms, mean of three rounds on the great hall under siege (102 dwarves), 1920 x 1080. "Frame" is from one frame to the next, the game running at 4x. Runners have no graphics card, and two runs on them differ by a good part.

| | Linux: Chromium | Firefox | WebKit | Mac: Chromium | Firefox | WebKit |
|---|---|---|---|---|---|---|
| A tick | 5.2 | 8.2 | 7.2 | 5.1 | 8.5 | 6.3 |
| The page's work in a frame, graphics | 20 | 32 | 56 | 21 | 30 | 41 |
| Frame, graphics | 24 | 32 | **149** | 38 | 30 | 50 |
| Frame, glyphs | 19 | 30 | **95** | 34 | 30 | 26 |
| Frame while the map is moved, paused, graphics | 11 | 14 | **82** | 18 | 14 | 20 |
| To the menu with the game there, graphics | 650 | 1,540 | 1,320 | 830 | 1,470 | **2,960** |
| The hash of the world (only tests ask for it) | 110 | 170 | **271** | 121 | 231 | **286** |

More than twice Chromium's:

- WebKit's frames on Linux. They are not slow on the Mac, in the same engine, so it is how WebKit draws on Linux, where nobody has Safari.
- The start in graphics in WebKit, on the Mac: three times as long (`T-1957-slow-start-in-safari`). In Firefox on Linux it is a little over twice.
- The hash, which no player waits for.

## Keys, wheel, sound

- With real key presses in a real window (Linux: `/`, `'`, `F1`, `F3`, `F6`, `F7`, `Ctrl+Z`, `Ctrl+M`, `Alt`), no key that the game uses opens anything of the browser's any more. F7 in Firefox asks about caret browsing and Alt shows its menu bar; the game uses neither.
- The wheel changes the level, with Shift it moves the map, with Ctrl it zooms, in all three. Ctrl + a real wheel never reached the page in WebKit's test window on Linux; given to the page by Playwright it zooms.
- The sound starts with the first key. In Firefox on the Mac the first key was an arrow and the sound came only with the letter after it: Firefox does not count an arrow as the player's wish.
- Dragging to designate, right click, panels, the store, export and import are in the end-to-end tests, and pass in both.

## Safari itself

Safari 27.2 on macOS 26.7, driven by its own `safaridriver` on GitHub's Mac (`safari.spec.ts`):

| | |
|---|---|
| Starts, in glyphs and in graphics | yes, after the mend above |
| The great hall under siege, two days | the same hash as Chromium every 50 ticks |
| The picture, glyphs | the same pixel for pixel |
| The picture, graphics | at most 2 of 255 apart |
| A frame at 4x, graphics / glyphs | 24 and 29 / 34 and 34 ms; Chromium on the same machine 51 and 44 / 43 and 38 |
| A tick, in glyphs / in graphics | 8.3 and 8.8 / 10.2 and 12.1 ms; Chromium 8.4 and 7.1 / 8.5 and 5.3 |
| The sound | runs after the first key |
| Asked to keep the page's store for good | refused (in a window driven by a program; a player's may be answered otherwise) |

The picture was taken with every canvas drawn on the processor, and from the canvas itself: Safari's screenshots are black on that machine. The save was put in through the game's Load screen with the file picker answered by the test, since the driver cannot answer it. The pace is from two runs, both given, which differ by up to 60%: in the second a tick in graphics was more than twice Chromium's (12.1 to 5.3 ms), in the first not. So no more than a hint.

## Not checked

- A person at a Mac: its touchpad, its own keyboard shortcuts, a screen of its own, how the sound sounds. What I expect there, from the code and from how macOS behaves, is in `T-1956-the-keys-of-a-mac`.
- Whether Safari deletes saves after a week, as its makers write (`T-1955-safari-forgets-halls`).
- The mouse cursor's own shape by eye: a screenshot does not show it.
- Any machine with a real graphics card. Windows. The version before the latest of each browser: Playwright has one of each.
- Edge. It is Chrome's engine.

## A check for every day

Proposed for `ci.yml`, whose owner is T-faster-checks; I have not touched it:

1. In the e2e job install `webkit` beside `chromium firefox` (about 25 s), and run `firefox.spec.ts` in WebKit too (6 s): one more project in `playwright.config.ts`, a copy of `firefox`'s with `devices['Desktop Safari']`.
2. One old save for a day in all three, to the same hash (12 s): `2026-12-29-siege-and-caravan` from `same-game.spec.ts`. It parted at tick 400 before, and would catch the next one.

In all well under a minute of runner time, by the times of these runs; the two together have not been run so.

Everything else stays in `browsers.yml`, started by hand before a release: about two hours and a half of runner time, an hour on the clock with few jobs at once, longer when GitHub has no Mac free.

## Method

`browsers.yml` with `playwright.browsers.config.ts` and `test/browsers/` ([testing-strategy.md](../../docs/process/testing-strategy.md) § Other browsers). Runs: 53161018697 and 53161862504 (before the mends), 53177715051 and 53178691703 (what a dropped line does in WebKit), 53174426501 (Linux, time), 53179740911 (Linux, everything else), 53181746358 (WebKit shard 1, real keys), 53188901787 and 53194320095 (Mac), 53195175897 and 53196183484 (why Safari did not start), and 53199106754: all of it on the finished code, at 7 jobs at once. There every job passed but the pace on the Mac, for which GitHub had no machine; its figures are of 53188901787.
