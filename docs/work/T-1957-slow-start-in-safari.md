# T-1957 — In Safari's engine the game takes three times as long to start in graphics

**Source:** [the other browsers](../../reports/audits/2027-01-01-other-browsers.md) § Time · **Kind:** performance · **Severity:** low · **Size:** S to find out, M to mend · **Needs:** nothing · **Status:** open

From opening the page to the game being there, graphics mode, a test build on GitHub's Mac (mean of six starts): Chromium 0.85 s, Firefox 1.6 s, WebKit 2.8 s. In glyph mode: 0.56, 0.96 and 1.3 s. On Linux WebKit takes 1.2 s in graphics and Firefox 1.5 s. What takes the time has not been looked at; the pictures of the art are drawn in those seconds (`ArtSheet.rest`), and that is where I would look first.

## Done when

It is known what WebKit spends the time on, and the start takes at most twice Chromium's on the same Mac (`test/browsers/pace.spec.ts`), or the reason why not is written down.
