# Sounds

**Owner:** content (`sounds`) · **Depends on:** [`../02-systems/24-ui-and-input.md`](../02-systems/24-ui-and-input.md) § Sound effects, [`music.md`](music.md), [`../02-systems/26-audio.md`](../02-systems/26-audio.md)

The sound effects are synthesized, as the music is: each row below is a recipe that the game renders into a short sample once, when sound first plays, and plays from then on at the loudness and the place § Sound effects gives it. There are no audio files. Every recipe was made for Deepholm. `npm run sounds:render -- <out-dir> [sound-id ...]` renders them to WAV files with the same code, to listen to them offline.

## Recipes

A sound is `Hits` strikes, `Hit gap` apart, each softer than the one before by a sixth. A strike adds three layers, each rising in `Attack` (2 ms, a blow's, where the cell is empty; a slow one, a horn's or a breath's, swells) and dying away with its own decay (the time it takes to fall to about a third):

- **Tone**: sines at `Tone` times each of the `Partials` (the first at full loudness, the second at half, the third at a third …), each partial decaying faster than the one before it; the pitch moves by `Glide` of itself over the decay, down when it is positive and up when it is negative. A metal strike has partials that are no whole multiples.
- **Thud**: a sine that starts at `Thud` and falls to half of it, for the body of a blow.
- **Noise**: white noise through a band-pass filter at `Noise` with the sharpness `Noise Q`, for the scrape, the chip and the splash.

`Tone (%)`, `Thud (%)` and `Noise (%)` mix the layers (0 for a layer that is not there); the whole sound is then scaled so that its loudest moment is `Level`. `Steps` gives each strike a pitch of its own, times the row's (`1 1.5`: the second a fifth up), so that two or three strikes make a call; empty, all are alike. A sound that would ring longer than the longest sample (`SOUND_MAX_S`) fades out over its last 0.4 s. A sound plays a little higher or lower each time, by up to `Vary`, so that repeats are not the same.

`Plays on` says what makes the sound (24 § Sound effects):

- `work:<job type>`: a dwarf working a job of that type, one strike every `Cadence`, while the game runs;
- `done:<job type>`: a job of that type completed (`JobCompleted`), where its worker stands;
- `event:<event type>`, or `event:<event type>.<field>=<value>` for those of that event whose field has that value: the event, at its `tile`, or where its creature stands (the `defenderId`, the `crafterId`, the `workerId` or the `id`, the first the event has); with `@<field>` after it, at the tile of that field instead (`event:EngineShot@from`, the catapult's own tile, not the face it strikes), or, for a creature's field (one ending in `Id`), where that creature stands (`event:FlierSwooped.species=crag_eagle@dwarfId`, the eagle's quarry, not the sky it dives from), or as before when the event has none. A `species` value is the creature row's id; a creature's field (one ending in `Id`) with a creature row's id for its value is matched when that creature is of that species (`event:DamageDealt.attackerId=blood_bat`, a blood bat's blow). Several conditions may follow one another, all of which must hold, and `!=` is one that must not (`moment:RaidArrived.kind!=thief`). An event of a foe that hides and that nobody has seen makes no sound;
- `door`: a creature stepping into a doorway;
- `water`, `magma`: that fluid moving (`FluidsChanged`) on a tile of the chunk;
- `work:craft@<building type>`: a dwarf working a `craft` job at a workshop of that type, in place of the plain `work:craft` row (26 § Workshop sounds);
- `moment:<event type>`, or `moment:<event type>.<field>=<value>`: the event wherever it happens, heard in the middle at full level while a fortress runs (26 § Moments); a `species` value is the creature row's id;
- `moment:SortieReturned.came=all`: a raid's party home with everyone who was sent (`came` is `some` when anyone is not);
- `ui:click`, `ui:toggle`, `ui:quill`: the interface's click and switch, and the pen of a tale (26 § Interface sounds);
- `ambient:<layer>`: a cue of an ambience layer (`birds`, `night`, `cave`, `magma`, `roost`, `feast`, `ghost`), played at random while the layer sounds, its `Cadence` the mean wait at the layer's full level (26 § Ambience).

`Gap` is the least time between two plays of the sound anywhere; a sound asked for sooner is not played. The routine sounds (`eat`, `drink`, `door`, `haul_drop`, and a siege's `ladder`, `rungs`, `catapult`, `stone_strike` and `stone_thud`, 24 `SOUND_GAME_GAPS`) count it in game time, so at 4× it lasts four times as long on the clock; the others count it in wall-clock time.

| id | name | Plays on | Cadence (ms) | Gap (ms) | Level (%) | Tone (Hz) | Partials | Tone (%) | Tone decay (ms) | Glide (%) | Thud (Hz) | Thud (%) | Thud decay (ms) | Noise (Hz) | Noise Q | Noise (%) | Noise decay (ms) | Hits | Hit gap (ms) | Vary (%) | Attack (ms) | Steps |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `pick` | pick on stone | `work:dig` `work:carve_stairs` `work:carve_ramp` `work:channel` `work:remove_construction` `work:harvest_ice` | 750 | 60 | 55 | 2300 | 1 2.41 3.93 | 45 | 60 | 0 | 150 | 35 | 35 | 3800 | 0.9 | 40 | 18 | 1 | 0 | 8 | — | — |
| `chop` | axe in wood | `work:chop` | 900 | 60 | 55 | 0 | — | 0 | 0 | 0 | 210 | 55 | 55 | 900 | 2.5 | 60 | 45 | 1 | 0 | 10 | — | — |
| `tree_fall` | a tree comes down | `event:TreeFelled` | 0 | 400 | 70 | 0 | — | 0 | 0 | 0 | 65 | 70 | 380 | 500 | 0.7 | 45 | 260 | 3 | 110 | 6 | — | — |
| `hammer` | hammer on a construction | `work:build` `work:deconstruct` | 820 | 60 | 55 | 1250 | 1 2.76 5.4 | 40 | 70 | 0 | 170 | 40 | 30 | 2500 | 1 | 30 | 15 | 1 | 0 | 7 | — | — |
| `craft` | tools at a workshop | `work:craft` `work:engrave` `work:smooth` | 1100 | 60 | 40 | 3300 | 1 1.52 | 25 | 25 | 0 | 0 | 0 | 0 | 5200 | 1.4 | 45 | 14 | 2 | 120 | 10 | — | — |
| `crafted` | a piece finished | `event:ItemCrafted` `moment:ArtifactMade` `moment:ArtifactGained.how=vault` | 0 | 300 | 35 | 1568 | 1 2 3 | 70 | 350 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 4 | — | — |
| `haul_drop` | a load set down | `done:haul_to_stockpile` `done:haul_to_depot` `done:haul_to_dump` | 0 | 150 | 45 | 0 | — | 0 | 0 | 0 | 120 | 60 | 55 | 600 | 1 | 40 | 40 | 1 | 0 | 12 | — | — |
| `door` | a door swings | `door` | 0 | 250 | 35 | 190 | 1 2 3 4 | 55 | 160 | -35 | 95 | 45 | 60 | 1400 | 4 | 20 | 120 | 1 | 0 | 10 | — | — |
| `water` | moving water | `water` | 0 | 1400 | 30 | 520 | 1 | 50 | 50 | -90 | 0 | 0 | 0 | 900 | 1.2 | 50 | 120 | 3 | 95 | 15 | — | — |
| `magma` | moving magma | `magma` `moment:MagmaLoose` | 0 | 2200 | 35 | 140 | 1 | 60 | 120 | -60 | 60 | 50 | 200 | 300 | 0.8 | 40 | 220 | 2 | 260 | 15 | — | — |
| `hit` | a blow lands | `event:DamageDealt` | 0 | 80 | 60 | 0 | — | 0 | 0 | 0 | 160 | 65 | 45 | 1600 | 0.8 | 55 | 35 | 1 | 0 | 12 | — | — |
| `parry` | a blow parried | `event:AttackResolved.outcome=parried` `event:AttackResolved.outcome=blocked` | 0 | 80 | 50 | 1850 | 1 2.71 4.16 | 65 | 180 | 0 | 0 | 0 | 0 | 3000 | 1 | 25 | 20 | 1 | 0 | 6 | — | — |
| `miss` | a blow misses | `event:AttackResolved.outcome=miss` | 0 | 80 | 30 | 0 | — | 0 | 0 | 0 | 0 | 0 | 0 | 1300 | 0.6 | 100 | 110 | 1 | 0 | 15 | — | — |
| `eat` | a dwarf eats | `event:MealEaten` | 0 | 400 | 30 | 0 | — | 0 | 0 | 0 | 0 | 0 | 0 | 2600 | 1.6 | 100 | 25 | 3 | 150 | 12 | — | — |
| `drink` | a dwarf drinks | `event:DrankWater` `event:DrankAlcohol` `event:DrankFromPlant` | 0 | 400 | 30 | 340 | 1 | 100 | 60 | -50 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2 | 280 | 10 | — | — |
| `dug` | rock falls free | `done:dig` `done:channel` `event:TunnelHeard` `event:TunnelClose` | 0 | 200 | 40 | 0 | — | 0 | 0 | 0 | 100 | 50 | 60 | 900 | 0.7 | 60 | 90 | 3 | 45 | 12 | — | — |
| `vein` | a vein found | `event:VeinFound` | 0 | 2000 | 35 | 2093 | 1 2 3 | 100 | 220 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3 | 90 | 3 | — | — |
| `built` | a building finished | `event:BuildingCompleted` | 0 | 300 | 40 | 784 | 1 2 | 70 | 200 | 0 | 140 | 40 | 40 | 0 | 1 | 0 | 0 | 2 | 110 | 4 | — | — |
| `death` | a creature falls | `event:CreatureDied` | 0 | 150 | 55 | 0 | — | 0 | 0 | 0 | 90 | 70 | 140 | 700 | 0.8 | 45 | 90 | 1 | 0 | 10 | — | — |
| `call` | an animal calls | `event:AnimalSpawned` `event:AnimalBorn` | 0 | 3000 | 30 | 900 | 1 2 | 70 | 120 | -30 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2 | 160 | 25 | — | — |
| `cry` | a hostile's cry | `event:HostileSpawned` | 0 | 2500 | 45 | 330 | 1 2 3 | 60 | 300 | 25 | 0 | 0 | 0 | 800 | 0.7 | 30 | 250 | 1 | 0 | 12 | — | — |
| `anvil` | hammer on an anvil | `work:craft@forge` `work:craft@magma_forge` `work:craft@runeforge` | 1000 | 60 | 50 | 1650 | 1 2.76 5.4 | 70 | 220 | 0 | 180 | 30 | 25 | 3000 | 1 | 20 | 12 | 1 | 0 | 5 | — | — |
| `furnace` | a furnace's roar | `work:craft@smelter` `work:craft@magma_smelter` `work:craft@wood_furnace` `work:craft@kiln` `work:craft@magma_kiln` `event:PyreLit` | 1800 | 60 | 35 | 0 | — | 0 | 0 | 0 | 80 | 30 | 300 | 260 | 0.5 | 80 | 380 | 1 | 0 | 12 | — | — |
| `saw` | a saw in wood | `work:craft@carpenter` `work:craft@bowyer` | 1300 | 60 | 35 | 0 | — | 0 | 0 | 0 | 0 | 0 | 0 | 2200 | 2 | 100 | 60 | 3 | 120 | 10 | — | — |
| `chisel` | a chisel on stone | `work:craft@mason` `work:craft@jeweler` `work:craft@mechanic` `event:LockPickHeard` | 950 | 60 | 35 | 4200 | 1 1.7 | 50 | 30 | 0 | 0 | 0 | 0 | 6000 | 1.2 | 50 | 12 | 2 | 90 | 10 | — | — |
| `bubble` | a pot bubbling | `work:craft@still` `work:craft@kitchen` `work:craft@alchemist` | 1400 | 60 | 25 | 400 | 1 | 100 | 40 | -80 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3 | 70 | 20 | — | — |
| `loom` | a loom's clack | `work:craft@loom` `work:craft@clothier` | 1300 | 60 | 30 | 0 | — | 0 | 0 | 0 | 260 | 60 | 25 | 3000 | 1.5 | 40 | 15 | 2 | 200 | 8 | — | — |
| `ladder` | a ladder thrown up | `event:LadderRaised` | 0 | 600 | 45 | 0 | — | 0 | 0 | 0 | 180 | 55 | 40 | 1100 | 2 | 50 | 35 | 3 | 90 | 10 | — | — |
| `rungs` | a ladder climbed | `event:LadderClimbed` | 0 | 600 | 35 | 0 | — | 0 | 0 | 0 | 240 | 45 | 25 | 1600 | 2.5 | 45 | 20 | 4 | 140 | 12 | — | — |
| `timber_fall` | timbers come down | `event:LadderPushed` `event:LadderDropped` `event:EngineSmashed` `event:DoorBroken` `event:OutdoorWrecked.how=broken` `event:OutdoorWrecked.how=torn_down` | 0 | 600 | 55 | 0 | — | 0 | 0 | 0 | 90 | 65 | 160 | 700 | 0.9 | 50 | 140 | 2 | 130 | 10 | — | — |
| `engine_set` | a catapult wound | `event:EngineSet@from` `event:MechanismToggled.newState!=fired` | 0 | 2000 | 40 | 150 | 1 2 3 | 40 | 90 | -20 | 0 | 0 | 0 | 2000 | 3 | 50 | 25 | 4 | 110 | 8 | — | — |
| `catapult` | a catapult throws | `event:EngineShot@from` | 0 | 1500 | 60 | 120 | 1 2 3 | 30 | 200 | 30 | 75 | 70 | 160 | 600 | 0.8 | 35 | 120 | 1 | 0 | 8 | — | — |
| `stone_strike` | a stone strikes the face | `event:EngineShot.hit=true` | 0 | 1500 | 60 | 0 | — | 0 | 0 | 0 | 70 | 70 | 220 | 1800 | 0.6 | 60 | 90 | 3 | 50 | 10 | — | — |
| `stone_thud` | a stone lands short | `event:EngineShot.hit=false` `event:DoorBreakAttempt.eaten!=true` | 0 | 1500 | 45 | 0 | — | 0 | 0 | 0 | 60 | 60 | 180 | 500 | 0.7 | 45 | 150 | 2 | 110 | 12 | — | — |
| `wall_break` | a wall comes down | `event:WallBroken` `event:Blasted` | 0 | 2000 | 65 | 0 | — | 0 | 0 | 0 | 55 | 70 | 400 | 700 | 0.6 | 60 | 350 | 3 | 120 | 8 | — | — |
| `screech` | an eagle's cry | `event:FlierSwooped.species=crag_eagle@dwarfId` `event:DamageDealt.attackerId=crag_eagle` | 0 | 3000 | 45 | 2600 | 1 2 | 100 | 380 | 35 | 0 | 0 | 0 | 3200 | 1.5 | 15 | 200 | 1 | 0 | 10 | — | — |
| `bite` | a blood bat bites | `event:DamageDealt.attackerId=blood_bat` | 0 | 400 | 40 | 3600 | 1 | 40 | 30 | -20 | 0 | 0 | 0 | 3000 | 1.2 | 60 | 25 | 2 | 50 | 15 | — | — |
| `alarm` | the alarm bell | `moment:AlertChanged.to=hearth` | 0 | 4000 | 60 | 880 | 1 2.76 5.4 | 100 | 600 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3 | 300 | 0 | — | — |
| `war_horn` | a war horn | `moment:RaidArrived.kind!=thief` `moment:AmbushSprung` `moment:CaptainCalls` | 0 | 6000 | 60 | 147 | 1 2 3 4 5 | 100 | 900 | -4 | 0 | 0 | 0 | 600 | 1 | 15 | 500 | 2 | 520 | 0 | — | — |
| `distant_horn` | a horn far off | `moment:ThreatWarning.kind!=beast` | 0 | 6000 | 35 | 196 | 1 2 3 | 100 | 800 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | — | — |
| `roar` | a monster's roar | `moment:MonsterEmerged` `moment:DeepStirred` `moment:BeastArrived` | 0 | 5000 | 60 | 110 | 1 2 3 | 50 | 450 | 35 | 70 | 50 | 500 | 420 | 0.6 | 60 | 450 | 1 | 0 | 8 | — | — |
| `toll` | a dwarf lost | `moment:CreatureDied.species=dwarf.faction=fortress.cause!=abroad` `moment:SortieLost` | 0 | 3000 | 55 | 196 | 1 2.4 3.9 5.2 | 100 | 1400 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2 | 900 | 0 | — | — |
| `caravan` | a caravan's bells | `moment:CaravanArrived` | 0 | 8000 | 40 | 1319 | 1 2 | 100 | 250 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 4 | 140 | 4 | — | — |
| `migrants` | migrants at the gate | `moment:ImmigrantsArrived` | 0 | 8000 | 45 | 659 | 1 2 3 | 100 | 500 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3 | 180 | 0 | — | — |
| `sulk` | a mood breaks | `moment:SulkHappened` | 0 | 5000 | 45 | 165 | 1 2 | 60 | 250 | 40 | 110 | 60 | 80 | 500 | 0.8 | 35 | 60 | 2 | 220 | 8 | — | — |
| `click` | a click | `ui:click` | 0 | 40 | 22 | 1800 | 1 | 60 | 12 | 0 | 0 | 0 | 0 | 4000 | 1 | 40 | 6 | 1 | 0 | 4 | — | — |
| `toggle` | a switch | `ui:toggle` | 0 | 60 | 22 | 1200 | 1 2 | 100 | 25 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2 | 50 | 3 | — | — |
| `bird` | a bird | `ambient:birds` | 2500 | 400 | 25 | 3400 | 1 | 100 | 70 | -25 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3 | 85 | 15 | — | — |
| `cricket` | insects at night | `ambient:night` | 1500 | 300 | 12 | 3700 | 1 | 100 | 8 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 5 | 35 | 6 | — | — |
| `drip` | a drip | `ambient:cave` | 3000 | 300 | 30 | 1400 | 1 | 100 | 35 | -70 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 20 | — | — |
| `blurp` | magma blurps | `ambient:magma` | 4000 | 600 | 40 | 90 | 1 | 40 | 150 | -40 | 60 | 60 | 220 | 220 | 0.8 | 40 | 200 | 1 | 0 | 15 | — | — |
| `flutter` | bats' wings | `ambient:roost` | 2200 | 300 | 22 | 0 | — | 0 | 0 | 0 | 140 | 30 | 15 | 900 | 0.9 | 70 | 18 | 6 | 45 | 20 | — | — |
| `squeak` | bats chittering | `ambient:roost` | 3000 | 300 | 14 | 3800 | 1 | 100 | 12 | -15 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 4 | 60 | 15 | — | — |
| `horn_out` | a horn as a party sets out | `moment:SortieLeft` | 0 | 8000 | 42 | 196 | 1 2 3 4 | 100 | 560 | 0 | 0 | 0 | 0 | 900 | 0.8 | 8 | 400 | 2 | 430 | 0 | 70 | 1 1.5 |
| `horn_home` | a horn, and all are home | `moment:SortieReturned.came=all` | 0 | 8000 | 48 | 196 | 1 1.004 2 3 4 5 | 100 | 700 | 0 | 0 | 0 | 0 | 900 | 0.8 | 8 | 400 | 3 | 380 | 0 | 60 | 1 1.5 2 |
| `horn_thin` | a thin horn, and not all are home | `moment:SortieReturned.came!=all` | 0 | 8000 | 30 | 196 | 1 2 | 100 | 620 | 3 | 0 | 0 | 0 | 1100 | 0.8 | 14 | 500 | 2 | 700 | 0 | 140 | 1.5 1 |
| `knock` | a knock at the door | `moment:TravellerOffered` `moment:GuestCame` `moment:RaidersOffer` | 0 | 8000 | 50 | 310 | 1 1.7 2.6 | 35 | 32 | 15 | 170 | 60 | 60 | 900 | 1.5 | 30 | 25 | 3 | 300 | 3 | — | 1 0.97 1.03 |
| `growl` | something below | `moment:CavernBreached.open=true` `moment:CavernOpened` `moment:MonsterSpawned.how=way` `moment:MonsterSpawned.how=woke` `moment:MonsterSpawned.how=came` `moment:ThreatWarning.kind=beast` `moment:VaultOpened.kind=tomb` | 0 | 20000 | 46 | 138 | 1 1.08 1.52 2.13 | 60 | 480 | 25 | 62 | 45 | 420 | 420 | 0.9 | 75 | 420 | 2 | 520 | 6 | 220 | 1 0.86 |
| `bones` | bones get up | `moment:RestlessRose` `moment:RevenantRose` `event:Raised` | 0 | 180000 | 40 | 720 | 1 2.3 | 45 | 22 | 0 | 0 | 0 | 0 | 1900 | 4 | 55 | 20 | 7 | 95 | 8 | — | 1 1.2 0.85 1.3 0.95 1.1 0.7 |
| `quill` | a pen on a page | `ui:quill` | 0 | 3000 | 16 | 0 | — | 0 | 0 | 0 | 0 | 0 | 0 | 2300 | 1.8 | 100 | 45 | 5 | 130 | 12 | 25 | 1 1.25 0.9 1.15 0.8 |
| `clink` | mugs meet | `ambient:feast` | 2600 | 300 | 14 | 1900 | 1 1.52 | 80 | 70 | 0 | 240 | 25 | 30 | 0 | 1 | 0 | 0 | 2 | 55 | 18 | — | 1 1.12 |
| `ghost` | somebody who is not there | `ambient:ghost` | 9000 | 6000 | 26 | 330 | 1 1.012 1.5 | 70 | 520 | 9 | 0 | 0 | 0 | 700 | 2.5 | 40 | 480 | 1 | 0 | 10 | 650 | — |
| `sealed` | old stone gives, and a hall rings behind it | `moment:VaultOpened` | 0 | 5000 | 54 | 98 | 1 1.5 2.01 3.02 4.1 | 70 | 1500 | 0 | 52 | 60 | 420 | 260 | 0.7 | 45 | 520 | 3 | 420 | 0 | 30 | 1 1 1.5 |
