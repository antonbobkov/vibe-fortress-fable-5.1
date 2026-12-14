# Sounds

**Owner:** content (`sounds`) · **Depends on:** [`../02-systems/24-ui-and-input.md`](../02-systems/24-ui-and-input.md) § Sound effects, [`music.md`](music.md)

The sound effects are synthesized, as the music is: each row below is a recipe that the game renders into a short sample once, when sound first plays, and plays from then on at the loudness and the place § Sound effects gives it. There are no audio files. Every recipe was made for Deepholm. `npm run sounds:render -- <out-dir> [sound-id ...]` renders them to WAV files with the same code, to listen to them offline.

## Recipes

A sound is `Hits` strikes, `Hit gap` apart, each softer than the one before by a sixth. A strike adds three layers, each rising in 2 ms and dying away with its own decay (the time it takes to fall to about a third):

- **Tone**: sines at `Tone` times each of the `Partials` (the first at full loudness, the second at half, the third at a third …), each partial decaying faster than the one before it; the pitch moves by `Glide` of itself over the decay, down when it is positive and up when it is negative. A metal strike has partials that are no whole multiples.
- **Thud**: a sine that starts at `Thud` and falls to half of it, for the body of a blow.
- **Noise**: white noise through a band-pass filter at `Noise` with the sharpness `Noise Q`, for the scrape, the chip and the splash.

`Tone (%)`, `Thud (%)` and `Noise (%)` mix the layers (0 for a layer that is not there); the whole sound is then scaled so that its loudest moment is `Level`. A sound plays a little higher or lower each time, by up to `Vary`, so that repeats are not the same.

`Plays on` says what makes the sound (24 § Sound effects):

- `work:<job type>`: a dwarf working a job of that type, one strike every `Cadence`, while the game runs;
- `done:<job type>`: a job of that type completed (`JobCompleted`), where its worker stands;
- `event:<event type>`, or `event:<event type>.<field>=<value>` for those of that event whose field has that value: the event, at its `tile`, or where its creature stands (the `defenderId`, the `crafterId`, the `workerId` or the `id`, the first the event has);
- `door`: a creature stepping into a doorway;
- `water`, `magma`: that fluid moving (`FluidsChanged`) on a tile of the chunk.

`Gap` is the least time between two plays of the sound anywhere; a sound asked for sooner is not played. The routine sounds (`eat`, `drink`, `door`, `haul_drop`, 24 `SOUND_GAME_GAPS`) count it in game time, so at 4× it lasts four times as long on the clock; the others count it in wall-clock time.

| id | name | Plays on | Cadence (ms) | Gap (ms) | Level (%) | Tone (Hz) | Partials | Tone (%) | Tone decay (ms) | Glide (%) | Thud (Hz) | Thud (%) | Thud decay (ms) | Noise (Hz) | Noise Q | Noise (%) | Noise decay (ms) | Hits | Hit gap (ms) | Vary (%) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `pick` | pick on stone | `work:dig` `work:carve_stairs` `work:carve_ramp` `work:channel` `work:remove_construction` `work:harvest_ice` | 750 | 60 | 55 | 2300 | 1 2.41 3.93 | 45 | 60 | 0 | 150 | 35 | 35 | 3800 | 0.9 | 40 | 18 | 1 | 0 | 8 |
| `chop` | axe in wood | `work:chop` | 900 | 60 | 55 | 0 | — | 0 | 0 | 0 | 210 | 55 | 55 | 900 | 2.5 | 60 | 45 | 1 | 0 | 10 |
| `tree_fall` | a tree comes down | `event:TreeFelled` | 0 | 400 | 70 | 0 | — | 0 | 0 | 0 | 65 | 70 | 380 | 500 | 0.7 | 45 | 260 | 3 | 110 | 6 |
| `hammer` | hammer on a construction | `work:build` `work:deconstruct` | 820 | 60 | 55 | 1250 | 1 2.76 5.4 | 40 | 70 | 0 | 170 | 40 | 30 | 2500 | 1 | 30 | 15 | 1 | 0 | 7 |
| `craft` | tools at a workshop | `work:craft` `work:engrave` `work:smooth` | 1100 | 60 | 40 | 3300 | 1 1.52 | 25 | 25 | 0 | 0 | 0 | 0 | 5200 | 1.4 | 45 | 14 | 2 | 120 | 10 |
| `crafted` | a piece finished | `event:ItemCrafted` | 0 | 300 | 35 | 1568 | 1 2 3 | 70 | 350 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 4 |
| `haul_drop` | a load set down | `done:haul_to_stockpile` `done:haul_to_depot` `done:haul_to_dump` | 0 | 150 | 45 | 0 | — | 0 | 0 | 0 | 120 | 60 | 55 | 600 | 1 | 40 | 40 | 1 | 0 | 12 |
| `door` | a door swings | `door` | 0 | 250 | 35 | 190 | 1 2 3 4 | 55 | 160 | -35 | 95 | 45 | 60 | 1400 | 4 | 20 | 120 | 1 | 0 | 10 |
| `water` | moving water | `water` | 0 | 1400 | 30 | 520 | 1 | 50 | 50 | -90 | 0 | 0 | 0 | 900 | 1.2 | 50 | 120 | 3 | 95 | 15 |
| `magma` | moving magma | `magma` | 0 | 2200 | 35 | 140 | 1 | 60 | 120 | -60 | 60 | 50 | 200 | 300 | 0.8 | 40 | 220 | 2 | 260 | 15 |
| `hit` | a blow lands | `event:DamageDealt` | 0 | 80 | 60 | 0 | — | 0 | 0 | 0 | 160 | 65 | 45 | 1600 | 0.8 | 55 | 35 | 1 | 0 | 12 |
| `parry` | a blow parried | `event:AttackResolved.outcome=parried` `event:AttackResolved.outcome=blocked` | 0 | 80 | 50 | 1850 | 1 2.71 4.16 | 65 | 180 | 0 | 0 | 0 | 0 | 3000 | 1 | 25 | 20 | 1 | 0 | 6 |
| `miss` | a blow misses | `event:AttackResolved.outcome=miss` | 0 | 80 | 30 | 0 | — | 0 | 0 | 0 | 0 | 0 | 0 | 1300 | 0.6 | 100 | 110 | 1 | 0 | 15 |
| `eat` | a dwarf eats | `event:MealEaten` | 0 | 400 | 30 | 0 | — | 0 | 0 | 0 | 0 | 0 | 0 | 2600 | 1.6 | 100 | 25 | 3 | 150 | 12 |
| `drink` | a dwarf drinks | `event:DrankWater` `event:DrankAlcohol` `event:DrankFromPlant` | 0 | 400 | 30 | 340 | 1 | 100 | 60 | -50 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2 | 280 | 10 |
