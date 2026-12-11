# T-1056 — A clip recorder (APNG) and the daily page on GitHub Pages

**Closed:** 2026-12-09, in 031a4bda.

**Source:** the owner's request of 2026-12-09 (the daily summary page moves to a public GitHub Pages page, with clips of the graphical mode instead of stills) · **Size:** M · **Needs:** none · **Status:** done

Tooling only: nothing in the game changes, no golden or world hash moves.

## What was done

- **Recorder.** `scripts/record.mjs` (`npm run record`) loads a save or a fixture headless as `screenshot.mjs --display graphics` does, plays it, and draws the graphical map every few ticks through the raster backend (`src/app/record.ts`). One renderer draws every frame and hears the game's events, with the clip's own presentation clock, so the map moves as on screen. Options as [tooling.md § Clips](../../04-implementation/tooling.md#clips) lists them.
- **Encoder.** `src/app/apng.ts`, over Node's `zlib`, no new dependency: each later frame stores only its changed rectangle (`fcTL` offsets, dispose op none), indexed colour when the clip has 256 colours or fewer, else RGB, rows filtered and deflated at level 9. Two choices beyond the brief, both for size: the recorder brings a clip to 255 colours by a median cut first (a graphical frame has about 1,500 colours; without it a 6 s clip was 2.4 MB in RGB), and the palette's spare entry is clear, so a later frame writes its unchanged pixels clear and is blended over rather than as source (a 6 s clip went from 1.17 MB to 160 KB). With 256 colours, or RGB, every frame blends as source.
- **Scenes.** `src/app/clip-scenes.ts`: `raid` (the goldens' `raidAtWagon`, moved here from `test/golden/iso/iso-harness.ts`, which re-exports it unchanged), `hexers`, `storm` and `fire`.
- **Pages.** `.github/workflows/pages.yml` runs on pushes to `master` and on dispatch; it always builds `master`, and checks the orphan branch `daily`, when it exists, out into `dist/daily/`.

## Follow-up for the owner

The `github-pages` environment lets only `master` deploy, so a push to `daily` does not run the workflow; after it, the workflow is run by hand on `master` (`gh workflow run pages.yml --ref master`), which publishes the latest `daily`. (Merge decision: this keeps the repository's deployment settings unchanged.)

## Tests

`test/unit/t1056-apng.test.ts`: a three-frame clip encoded and decoded again, its chunk order and CRCs, sequence numbers, changed rectangles, blend ops, delays and the composed frames; an RGB clip; a repeated frame folded into a delay; the row filters and the median cut.
