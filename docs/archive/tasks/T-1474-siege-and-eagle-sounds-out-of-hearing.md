# T-1474 — The catapult's throw and the eagle's dive cry are out of hearing from the level they are watched on

**Closed:** 2026-12-23, in 60f946c3f.

**Source:** play-test 31 (`reports/audits/2026-12-23-playtest-31.md`, finding 2) · **Severity:** minor — two of the ten new siege and flier sounds never play in the place a player watches them from · **Size:** S · **Needs:** a decision (hear an outdoor sound by what is drawn, or move the two triggers) · **Status:** open

## Why

The test build makes no audio context, so I fed the game's own `SoundBoard` and ambience levels (`src/ui/sounds.ts`, `src/ui/ambience.ts`) from saves of my forts played on headless (`out/pt31/audio.mjs`, a read-only probe), with the view where I had watched each thing in the browser:

- **Siege** (Pinegate, Summer 21–22, view at the courtyard gate, z33, 41 × 41 tiles): every ladder event was heard (`ladder` ×2, `rungs`, `timber_fall` ×3) and every stone's landing (`stone_strike` ×4, `stone_thud` for the miss). `engine_set` and `catapult` never played, though `EngineSet` came twice and `EngineShot` five times. The catapult stood at (60,54,31), on the hillside two levels below the gate, in plain view in the graphics map (picture `catapult-and-gate`); its rows are heard `@from`, its own tile, and `SOUND_LEVELS` (1) drops a sound more than a level off the view's.
- **Eagle** (Pinegate, a crag eagle brought on, view at the farm, z33): `screech` played for its blow on the rabbit and its blow on Thyra, but not for its first dive at her (`FlierSwooped`), the cry 26 names first. `FlierSwooped` has no tile, so it is heard where its `id`, the eagle, is: soaring `SOAR_LEVELS` (2) over the ground, out of hearing from the ground's level.
- **Roost** (Cloudcrag, view at the roost, z22): the `roost` layer was up in every look (1, 0.45 once some slept). Fine.

On a flat map with the catapult on the gate's level, and with the eagle already down at its quarry, both are heard; on hilly ground, and for the eagle's first cry always, they are not.

## What to do

Decide:

- **A. Move the two triggers.** The eagle's first cry is heard at its quarry (`FlierSwooped` … `@dwarfId`, which needs `whereOf` to read a creature field as where that creature stands); the catapult's two rows at the face (`@tile`), where its stone lands. Pro: two rows and a few lines. Con: the throw is heard at the target, not the engine.
- **B. Hear an outdoor sound by the open sky.** A sound on a tile under the open sky (`outdoor`) that the view draws is heard whatever its level (with the level gain), as the cut view draws every outdoor level below. Pro: right for every surface sound on a hill. Con: a rule change in 26 § Sound effects.

My pick: **A** for the eagle's cry, **B** for the catapult.

## Spec

- `docs/02-systems/26-audio.md` (§ Sound effects: where a sound is heard, `SOUND_LEVELS`; § Siege and flier sounds).
- `docs/03-content/sounds.md` (§ Recipes: the `@field` place).

## Tests

- A sound test: an `EngineShot` from a tile two levels below the view's, on open ground in the columns in view, plays `catapult` (B); a `FlierSwooped` whose eagle is two levels over the view plays `screech` when its quarry is in view (A).

## Decision

2026-12-23 (t-pt31-minors): the work file's pick, **A** for the eagle, **B** for the catapult.

- **B, the open sky.** A sound on a tile under the open sky (`outdoor`) below the view's level is heard down to `SOUND_OPEN_LEVELS` (4) below it, as one `SOUND_LEVELS` off is (its level gain counted for one level): the view looks down on it through the open air. It covers every placed sound (an event's, a work strike, a door, moving water), so a hillside is heard as it is drawn; a sound under a roof or in rock keeps the old `SOUND_LEVELS` rule, and nothing above the view's level changes (the cut view does not draw it). 24 § Sound effects and its constants table.
- **A, the eagle's cry.** `screech`'s `FlierSwooped` trigger is `@dwarfId`: an `@<field>` ending in `Id` is heard where that creature stands (sounds.md § Recipes). Its blows (`DamageDealt`) were heard at the quarry already.
- Audio only: no system, content number or random stream of the simulation moves.
- Test: `test/unit/ui/t-1474-open-sky-sounds.test.ts`.

Verified 2026-12-23: ci.yml run 51319666959 green on 02fad5803 (e2e: 64 passed); world hashes unchanged; paired sweep measure.yml run 51319671109 against base 51274741427: pass (deaths +2.5, ± 2.06; living +4.25, ± 5.53; 11 of 80 timelines moved).
