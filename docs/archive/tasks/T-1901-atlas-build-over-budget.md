# T-1901 — Drawing the art at the start is over its budget again

**Closed:** 2026-12-31.

**Source:** the graphics measurements of [the level change](../../../reports/audits/2026-12-31-changing-level.md) · **Kind:** speed · **Severity:** low · **Size:** S to M · **Status:** done

The art is drawn once, when graphics mode first starts. Its budget is 1.5 s ([performance-budget.md](../../01-architecture/performance-budget.md) § Performance), and it took 1.16 s when last measured. The browser check `atlas-build.spec.ts` (T-978, cold) now fails, on the base of the level change as well as with it: three runs of the base gave 1.72, 1.66 and 1.95 s, and two of three runs with the level change failed too (1.93 and 1.53 s). Two of the base runs were on the same kind of machine as the 1.16 s (AMD EPYC 7763).

Nobody saw it, because the whole `graphics` suite of `measure.yml` stopped at its first line from 2026-12-26 on: `src/render/sprites/measured.ts` imported its table in a way that only the game's own build understands. That import is mended with the level change.

**What to do:** find which art batch grew (`atlas-build-batches.json` in the run's files has each), then make it cheaper, or say why the budget should move.

**Check:** `gh workflow run measure.yml -f suite=graphics`; T-978 passes on two runs.

## Outcome

**The game no longer waits for its art.** A picture is drawn when something first wants it, and the rest in spare time: on the menu while the game is loading, then at the end of each frame until it has taken 8 ms. From Continue, pressed at once, to the hall: 2.87 and 2.78 s before, 1.32 and 1.33 s after on one machine (4.82 and 4.54, 2.04 and 2.03 on a slower one). After six seconds on the menu nothing changes. [The report](../../../reports/audits/2026-12-31-art-at-the-start.md) has the table.

- **Which batch grew:** the creatures, by about 340 of some 350 ms since d2b4d091e, the last commit within the budget: 13,212 pictures instead of 10,606. Nothing had become slower.
- **All of it at one go** is 16 to 18% less work than before: within the budget in 16 checks of 16 on four kinds of machine, where the base missed 7. On the EPYC 7763 there is little to spare (1.46 to 1.53 s).
- **The pictures are the same:** all 25,258 compared, in order and shuffled.
- **In a frame** at most 14.4 ms of art was drawn, right after the first picture.
- **Worse:** the first `F6` from glyphs stops the page for 0.51 to 0.58 s in one piece instead of 0.39 to 0.42, though the picture comes in 0.6 s instead of 3.2.

**Budgets:** 1.5 s for all the art at one go stays (`atlas-build.spec.ts`). What a player waits for has its own: 150 ms before the first picture and 16 ms in a frame (`art-at-the-start.spec.ts`), both in the `graphics` suite.

**Not checked:** a real graphics card or slow computer, Firefox and Safari, a new game (only Continue was timed).

## Progress

Done. The code is `src/render/sprites/art-sheet.ts` (`ArtSheet.frame`, `rest`), `atlas.ts` (`pageOf`, `ahead`) and `Game.drawArtAhead`; the tests are `t1901-art-when-wanted.test.ts` and `t1901-art-in-the-frames.test.ts`. CI run 52974240563 and the graphics suite's run 52974244307 are green on the finished code.
