# T-1110 — The graphics screenshot draws the old level after the level keys

**Closed:** 2026-12-10, in 1157c753.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

`screenshot.mjs --screen --display graphics` (`tooling.md` § Screenshots) renders the game once after its keys. After `--keys "<,<,<,<,<,<"` on `played-halls` the level gauge and the status bar say z 26, but the map is still the surface at z 32, gatehouse and all: the iso map's layers for the new level are not built by that one render, and the picture keeps the old ones. A `--click` then picks a tile of level 26 under a picture of level 32. The other way round, `--at 25,14 --z 26` draws the halls, but at `--window 1920x1080` the status bar and the gauge then say z 32 and a `--click` on a hall tile picks nothing on 26. A play-test that steps down a level to look at the halls gets a wrong picture or a wrong click with no warning.

- Reproduce: `npm run record -- --fixture played-halls --ticks 30 --out out/x.png --keep out/halls.deepholm`, then `npm run screenshot -- out/halls.deepholm --screen --display graphics --keys "<,<,<,<,<,<"` (surface shown, "z 26" in the status), and `… --window 1920x1080 --at 25,14 --z 26 --click 25,14` (halls shown, "z 32", no Look).

## What to do

- In `screenOfSave` (`src/app/screenshot.ts`), render until the map view has no layer left to build (or a fixed few frames) after the keys, after each click's centring and before the picture; and make `--at`/`--z` set the game's level as `centerOn` does at every window size. Check the browser game has neither fault (it renders every frame, so a stale frame there lasts one frame at most).

## Tests

Unit: a screen of `played-halls` with six `<` presses draws the same map pixels as one centred with `--at` on that level; at 1920 × 1080 `--z 26` leaves the status bar's level at 26.

## Done

- `screenOfSave` renders until the map has drawn its view whole (`Game.mapSettled`, at most `SCREEN_SETTLE_FRAMES`): after the keys when a click follows, after a click's centring, and before the picture. tooling.md § Screenshots says so.
- The browser game renders every animation frame, paused too, so a held view lasts while its layers are built and no longer: no fix there.
- The 1920 × 1080 `--at 25,14 --z 26 --click 25,14` case no longer reproduces at this commit (status bar z 26, Look opens on the dwarf there); the test keeps it so.
