# T-1165 — At 4× one routine sound plays once or twice a second: the hearth slurps, the halls creak

**Source:** [play-test 9](../../reports/audits/2026-12-13-playtest-9.md) · **Size:** S–M · **Needs:** the owner's pick of A, B or C · **Status:** open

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
