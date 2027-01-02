# T-1957 — In Safari's engine the game takes three times as long to start in graphics

**Closed:** 2027-01-01, in 1377459b4.

**Source:** [the other browsers](../../../reports/audits/2027-01-01-other-browsers.md) § Time · **Kind:** performance · **Severity:** low · **Size:** S to find out, M to mend · **Needs:** nothing · **Status:** done (2027-01-01), nothing to mend in the game

From opening the page to the game being there, graphics mode, a test build on GitHub's Mac (mean of six starts): Chromium 0.85 s, Firefox 1.6 s, WebKit 2.8 s. In glyph mode: 0.56, 0.96 and 1.3 s. On Linux WebKit takes 1.2 s in graphics and Firefox 1.5 s. What takes the time has not been looked at; the pictures of the art are drawn in those seconds (`ArtSheet.rest`), and that is where I would look first.

## Done when

It is known what WebKit spends the time on, and the start takes at most twice Chromium's on the same Mac (`test/browsers/pace.spec.ts`), or the reason why not is written down.

## Progress

It is WebKit's own start, not the game's work. Nothing in the game was changed.

- **Where the time goes.** In a page of a WebKit just started, one call, the first `putImageData`, most often waits 0.8 to 1.2 s; the same call takes 1 ms on a later load. The game's own steps together take a few tenths of a second, as in Chromium.
- **With no game at all** the first pixels of a canvas take 0.27 to 0.58 s in WebKit on that Mac, whichever call asks for them, and 1 to 7 ms in Chromium (run 53220464594). That the wait is longer under the game was not followed further.
- **The same page again in the same browser:** WebKit 1.31 s, then 0.28 to 0.33 s; Chromium 0.43, then 0.15 to 0.29 s (run 53213644898).
- **Safari itself**, opened once: 2.5 s, then 0.35 to 0.46 s (run 53212801249). On another, slower Mac beside Chromium, mean of six: graphics 1.48 s and Chromium's 1.53 s, glyphs 1.09 and 0.98 s (run 53214301204).
- **Drawing the art ahead**, the first guess, costs Safari 0.05 to 0.1 s.

`pace.spec.ts` opened a new browser for each measure, and so counted its start. It now tells the first page by itself: WebKit 2.9 s, and 1.7 s in graphics and 1.2 s in glyphs after it; Chromium 0.74, 0.71 and 0.56 s. In graphics that is still 2.4 times Chromium's, over the twice asked for: each measure there is a new page with nothing kept, where WebKit often waits again. Safari's own driver, which keeps its page, does not show it.

**What is left:** a player waits a second or two once, when Safari has just been opened.
