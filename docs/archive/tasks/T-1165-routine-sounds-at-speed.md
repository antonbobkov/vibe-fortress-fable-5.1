# T-1165 — At 4× one routine sound plays once or twice a second: the hearth slurps, the halls creak

**Closed:** 2026-12-14, in 9e37a114.

**Source:** [play-test 9](../../../reports/audits/2026-12-13-playtest-9.md) · **Size:** S–M · **Needs:** the owner's pick of A, B or C · **Status:** open

## Why

Play-test 9 logged every sound the prod build started over 30 minutes of the reference fortress at 4× with the view on its hearth, and 3 minutes of a two-year fortress (seed `pt9-a`, 51 dwarves) at 4× on its hall:

| Where | Sounds a second | What they were |
|---|---|---|
| Reference fortress, hearth, 4× (30 min) | 1.3 | `drink` 60 a minute, `eat` 20–49 a minute; everything else under 5% |
| `pt9-a` day 180, hall, 4× (3 min) | 4.4 | `door` 326 (1.8 a second), `haul_drop` 129, `craft` 104, `drink` 86, `crafted` 74, `eat` 64 |

Nothing breaks a limit: each sound keeps its `Gap` (`door` 250 ms, `eat` and `drink` 400 ms) and the rate stays under `SOUND_MAX_PER_S`. But the gaps are in wall-clock time while the events come at game speed. At 4× a fortress of 50 to 80 dwarves eats, drinks and opens doors four times as often a second, so one routine sound repeats about every second for as long as the player watches. Over an hour at the hearth that is about 3,600 slurps; in `pt9-a`'s hall a door creaks every half second. The owner's notes ask for more sound, not less, so the fix is variety and spacing, not silence.

## What to do

Pick one (or A with C):

- **A. Gaps in game time for the routine one-shots.** For sounds of routine events (`eat`, `drink`, `door`, `haul_drop`), multiply the `Gap` by the game speed, so at 4× they come as often a second as at 1×. Work sounds and fights keep wall-clock gaps.
- **B. A per-sound cap a second.** No sound id starts more than once in `SOUND_SAME_MIN_S` (say 2 s), whatever its gap, so a crowd's eating is a sound now and then.
- **C. Variety.** Two or three takes of `eat`, `drink` and `door` (a different pitch band, a different number of hits), chosen in turn, and the hearth's own crackle as a quiet loop while the hearth is in view, so a busy hall is several sounds and not one.

## Tests

Unit (`t-new-music-sounds.test.ts` style, a fake sound output): at speed 4, 40 `MealEaten` events in 10 s of a visible hall start no more `eat` sounds than at speed 1 (A), or no more than one every `SOUND_SAME_MIN_S` (B); the work sounds and `hit` are unchanged.

## Decision (owner, 2026-12-14)

Option A: gaps in game time for the routine one-shots (`eat`, `drink`, `door`, `haul_drop`). Their `Gap` scales with the game's speed, so at 4× it lasts four times as long on the clock; the work sounds and the fights keep wall-clock gaps. B and C are not done.

## Progress

Done on branch `t-sound`. `SOUND_GAME_GAPS` (24 § Tuning constants) lists the routine sounds; `SoundBoard.frame` takes the game's speed (the app passes the host's, paused counts as 1) and `gapOf` multiplies those sounds' gaps by it. Spec: 24 § Sound effects (Not too many), the tuning table, sounds.md § Recipes (`Gap`).

Measured with the board and seeded events at the logged rates (`t-new-music-sounds.test.ts` § T-1165):

| At 4× | Before | After |
|---|---|---|
| `pt9-a` hall, routine sounds a second | 3.2 (door 1.8) | 1.8 (door 0.8) |
| `pt9-a` hall, all sounds a second (with the 1.0 a second of work sounds and the rest) | about 4.4 | about 2.8 |
| Reference hearth, sounds a second | 1.4 (drink 66 a minute) | 0.7 (drink 29 a minute) |

Gap scaling caps the rate; it equals 1×'s rate only where the gap already bound at 1×. In a busy hall it thins the routine sounds by about half, the door by more.

Gates: CI 49370503755 green on the merged head (e2e: 61 passed); goldens and world hashes unchanged.
