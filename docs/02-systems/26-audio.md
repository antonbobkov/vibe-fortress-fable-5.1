# 26 Audio

**Owner:** `ui/` (`sounds.ts`, `ambience.ts`, `music.ts`) and `platform/` (`audio.ts`, `sound-synth.ts`, `ambience-synth.ts`) · **Depends on:** [24-ui-and-input.md](24-ui-and-input.md) § Music and § Sound effects, [`../03-content/sounds.md`](../03-content/sounds.md), [`../03-content/music.md`](../03-content/music.md), [`../01-architecture/architecture-overview.md`](../01-architecture/architecture-overview.md)

## Purpose

Let the player hear the fortress: the work in view, the moments that matter wherever they happen, the interface under the pointer, and a quiet bed of the place the view shows, all from code (no audio files), never loud, never grating at 4×, and never able to move the world. Audio was a future extension of the scope ([`../00-vision/scope.md`](../00-vision/scope.md)); this document gathers it. The music and the sound effects heard in view keep their rules in 24 § Music and § Sound effects; this document adds the mix over them (master volume, mute, ducking), the moment and interface sounds, the workshops' own sounds, and the ambience.

## Concepts

- **Presentation only.** Every part of audio is a listener on the event bus and a reader of readers. It never submits a command, never draws on the simulation's random streams, and keeps nothing in a save, so a world, its hash and its saves are the same with audio on, off, or never made (`simulation-core.md` § Determinism).
- **Buses.** Four buses meet in the master: the music, the world (the sound effects heard in view, 24 § Sound effects), the ambience (§ Ambience), and the cues (the moment and interface sounds). The music, the world and the ambience pass through the duck (§ Ducking); the cues do not, so an alarm is heard over everything.
- **Moment.** A sound of something the player wants to know wherever it happens: an alarm, a raid, a monster, a dwarf lost, a caravan, migrants, a mood break, a party that sets out or comes home, a knock at the door. It is heard in the middle, at its full level, whatever the view shows.
- **Ambience layer.** One part of the bed: a loop (wind, rain, cave air, magma) or a stream of short cues scattered at random (birds, night insects, drips, magma blurps, a roost's bats, mugs at a feast). Each layer has a level from 0 to 1 that the place of the view gives it (§ Ambience).

## Rules

### The mix

- **Volumes.** The Master volume (0 to 100, default 80) scales every bus as `(volume / 100)²`; the Music, Sound and Ambience volumes scale their own buses the same way under it (Sound volume scales the world and the cues). Each bus has its on/off setting too: Music, Sounds, Ambience.
- **Mute.** The Mute all setting (default off) silences every bus at once without changing any other setting; the mute key (`Ctrl+Shift+M` by default, beside the music key's `Ctrl+M`; a Global row of the keymap, rebindable in Settings › Keybindings) turns it on and off on every screen, as the music key does (24 § Music), and is kept from the browser as every Ctrl key the keymap binds is. On the fortress screen the status row says "All sound muted." or "Sound on.". Muted, the music stops as music turned off does, no sound or ambience plays and no event is kept for them; unmuted, each part starts again as it does when turned on.
- **Saved with the settings.** Every volume and on/off of audio is a preference in the browser's settings store (24 § Settings), not in a save game; a stored value that is not a step of 10 from 0 to 100, or not a boolean, reads as its default, field by field.
- **The browser's rules.** As 24 § Music says: no audio context exists before the player's first key press or click, nor while every part is off, muted or at volume 0; the context is suspended `MUSIC_SUSPEND_DELAY_S` after the last part stopped wanting it, and resumed when one wants it again. Headless runs, the tests and the e2e build make no audio context, so they play nothing.

### Ducking

When a sound of `AUDIO_DUCK_SOUNDS` plays (the alarm, the war horn, a monster's roar, the toll for a dwarf lost), the duck brings the music, the world and the ambience down to `AUDIO_DUCK_GAIN` of their loudness within a few hundredths of a second, holds them there `AUDIO_DUCK_HOLD_S`, and lets them back over `AUDIO_DUCK_RELEASE_S`. A second ducking sound while ducked holds them down from its own start.

### Moments

A sound row whose `Plays on` is `moment:<event type>`, with conditions on its fields or without (`moment:<event type>.<field>=<value>`; `03-content/sounds.md` § Recipes) is a moment: it is heard while a fortress runs, on the fortress screen and on every screen over it, in the middle (no pan), at the row's level, wherever the event happened and whatever the view shows. A `species` field is matched by the creature row's id (`species=dwarf`). It keeps its row's `Gap` (wall-clock time) and counts against the rate of 24 § Sound effects like any sound; a moment is always placed before the sounds of the view in a frame, so the rate never lets one go for a pick. A hidden tab, Sounds off or Mute all plays none, and none is kept for later.

What each new kind of event gets is chosen by one rule: a sound of its own only where the player should feel something before he reads the line, an existing sound where the event is of its kind, and silence for the rest, which is most. So:

- **A raid of the hall's own** (27). A horn blows two notes as the party steps off the map (`horn_out`). It blows again as they come home: three full notes when everyone who was sent is there (`horn_home`), two thin ones that fall when anyone is not (`horn_thin`). The bell does not toll for those the thin horn has told of, but it does for a party that is lost. The runner, the waiting and the overdue are read, not heard.
- **Someone at a door who waits for an answer** knocks three times (`knock`): a snowed-in traveller, a guest or a Thane's rider (28), raiders shut in who make an offer.
- **Something can now walk in** (`growl`): a cavern lies open to the hall, a creature of one woke, came or found a way, a great beast is on its way. A breach that is only a sight has none. The beast that arrives roars.
- **A sealed vault that opens** has stone that gives and a hall that rings behind it (`sealed`); a king's tomb growls under it, since its guardian wakes. The artifact has the bright note of a finished piece when a dwarf takes it up out of the vault.
- **The dead who get up** rattle (`bones`): the risings, the dead king, and in view a body a bone-caller raises. Its `Gap` is three minutes, since on an old battlefield they rise every night of a season.
- **A captain who calls a dwarf out** blows the war horn once more. **An artifact finished** has the bright note of a finished piece, wherever the view is. **Magma let loose** is heard anywhere as moving magma is in view.
- **What is not known makes no sound.** A thief comes unseen (18), so no horn is blown for one, and a hostile creature that hides and that nobody has seen makes no cry.

While a tale's fight is watched ([27](27-sorties.md) § The tale) the sounds of the view are that fight's, heard from its picture and at its pace; the hall is silent, its ambience too, and no moment plays: the end of a dwarf in a tale is no news.

### Interface sounds

`ui:click`, `ui:toggle` and `ui:quill` rows are the interface's sounds, heard on every screen (the menus before a fortress too), on the cue bus, at the Sound volume:

- **Click**: a press of the primary button on something the screen draws as clickable (a button, a row, a tab, a caption key; anything with a hit region), not on the map.
- **Toggle**: a setting turned on or off or stepped (Settings, the music key, the mute key as it unmutes), the display switched, and the game paused or resumed (the speed going to or from 0), whatever did it.
- **Quill**: a pen scratches as a tale's next line is told under its fight (27 § The tale), and once as a tale opens that has only words. A line that a jump passes over makes none.

Each keeps its row's `Gap`, so a held key or a fast double click does not chatter.

### Workshop sounds

A `work:craft@<building type>` row is the sound of a crafting job worked at a workshop of that type: a dwarf in view working a `craft` job whose workshop (the job's target building, or the building on the worker's tile) is of that type strikes that row instead of the plain `work:craft` row, at that row's cadence. So the forge rings an anvil, the smelter and the kilns breathe a furnace's roar, the carpenter saws, the mason and the jeweler chisel, the still, the kitchen and the laboratory bubble, and the loom and the clothier clack. A workshop with no row of its own taps the plain craft sound.

### Siege and flier sounds

18's siege breakers (18 § Siege breakers, ladders and the catapult) and 08's fliers (08 § Fliers) are heard in view as every `event:` row is (24 § Sound effects: the falloff, the levels, the rate), each row of `03-content/sounds.md`:

- **Ladders.** A ladder thrown up against a wall clatters (`ladder`, `LadderRaised`); the first raider over it knocks up its rungs (`rungs`, `LadderClimbed`); pushed down, or let fall when its carrier drops it, it crashes (`timber_fall`, `LadderPushed`, `LadderDropped`), as a smashed catapult does (`EngineSmashed`).
- **The catapult.** It creaks as it is wound (`engine_set`, `EngineSet`) and thumps as it throws (`catapult`, each `EngineShot`), both heard at the catapult's own tile (the event's `from`, a trigger's `@from`), not at the face it aims at, and, standing in the open below a gate on a hill, heard from the gate's level as every sound under the open sky below the view is (24 § Sound effects, `SOUND_OPEN_LEVELS`); the stone cracks on the face when it hits (`stone_strike`, `EngineShot` with `hit`) and thuds on the ground short of it when it misses (`stone_thud`). A wall that comes down rumbles (`wall_break`, `WallBroken`), a ram's break as a stone's.
- **The fliers.** A crag eagle cries as it dives at a dwarf for the first time (`screech`, `FlierSwooped` of a crag eagle, heard where its quarry stands, `@dwarfId`: the eagle soars `SOAR_LEVELS` over the ground, out of hearing from the ground's level, and the player watches the dwarf) and as each dive's blow lands (`DamageDealt` by a crag eagle: a dive ends at that blow, and 08 announces only the first dive); a blood bat's bite snips (`bite`, `DamageDealt` by a blood bat), over the blow's own `hit`. A roost's colony is heard in the ambience's `roost` layer (§ Ambience), not by events: a flit is a move, and a dozen bats flitting would drown the rate.
- **At speed.** The ladders' and the catapult's rows are of 24's `SOUND_GAME_GAPS`, their `Gap` counted in game time, so at 4× a siege is heard as at 1× and not as a drumroll.

### Mechanisms, doors and blasts

A mechanism that moves (`MechanismToggled`: a gate, a bridge, a floodgate, a hatch) creaks where it stands as a catapult is wound (`engine_set`); a blast trap that is set off has the blast's sound alone. A blow on a door thuds (`stone_thud`), a door that breaks and a building that is broken or torn down come down as timbers do (`timber_fall`), and a blast rumbles as a wall that falls (`wall_break`). A picklock's scratching (`LockPickHeard`) is a chisel's, a tunnel's digging (`TunnelHeard`, `TunnelClose`) that of rock falling free. All are heard in view.

### Ambience

The ambience is a bed of layers that follows the place the fortress view shows, while a fortress runs, on its screen and on every screen over it. It plays nothing before a fortress, nor while the tab is hidden, Ambience is off, Mute all is on or a volume it needs is 0. It reads only the view and readers: the map, the calendar, 06's weather and 08's wild animals (a roost's bats), and the few things that have a place (below).

- **The place.** The place is read every `AMBIENCE_PLACE_S`, from the tiles of the view's level looked at every `AMBIENCE_SAMPLE_TILES` tiles across the columns in view. **Outdoors** is the share of them that are open to the sky (03 `outdoor`), from 0 to 1, so a view of the surface's edge mixes the sky's layers with the mountain's; the rest is **under the mountain**, in a **cavern** when the view's level lies in a cavern band (`CAVERN_1_Z_MIN`–`CAVERN_1_Z_MAX`, and the second and third) or one level under one, where its ground is, and in the **halls** otherwise. **Magma** is the share of the tiles looked at that hold magma on the view's level or the level below, over `AMBIENCE_MAGMA_SHARE` (at most 1); a view at the Sea of Fire's top or below (`MAGMA_SEA_TOP_Z` + 1) hears at least `AMBIENCE_SEA_LEVEL` of it.
- **Things with a place.** A fall, a fire, the midwinter feast and one of the lingering dead are heard from where they are, and before they are in view: as loud as a sound in view (24 § Sound effects: `SOUND_FALLOFF` from the view's centre to its edge, `SOUND_PAN` to the side), fading to nothing over `AMBIENCE_NEAR_TILES` outside the columns in view, and `AMBIENCE_NEAR_LEVEL_GAIN` of that for each level off the view's, up to `AMBIENCE_NEAR_LEVELS`. Of several of a kind the loudest is heard, once. A fall or a fire on a tile the hall has not discovered makes no sound. Of many tiles at most `AMBIENCE_NEAR_LOOKS` are looked at, and of a feast's guests the first `AMBIENCE_FEAST_GUESTS`, so the reading does not grow with the map or the hall.
- **The hush of the mist.** On a mist night (18 § Mist nights), from dusk to sunrise, the wind, the rain, the birds and the night insects keep `AMBIENCE_MIST_HUSH` of their levels. The mist has no sound of its own: what tells of it is what stops.
- **The layers.** Each layer's level, from 0 to 1:

| Layer | Kind | Level |
|---|---|---|
| `wind` | loop | Outdoors times the weather's (clear, overcast, heatwave 0.45; fog 0.25; rain 0.6; cold snap 0.6; snow 0.8; storm 1), 0.15 more in winter, at most 1 |
| `rain` | loop | Outdoors times rain 0.6, storm 1, other weather 0 |
| `birds` | cues | By day, outdoors times spring and summer 1, autumn 0.5, winter 0, times clear, overcast and heatwave 1, fog 0.5, cold snap 0.3, rain, storm and snow 0; by night 0 |
| `night` | cues | By night, outdoors times spring 0.6, summer 1, autumn 0.3, winter 0; rain, storm and snow 0; by day 0 |
| `cave` | loop and cues | Under the mountain's share times a cavern's 1 or the halls' `AMBIENCE_HALLS_LEVEL` |
| `magma` | loop and cues | The place's magma |
| `roost` | cues | The roost bats in view (a flier of a roost's colony, 08 § Fliers, on the view's level or `SOUND_LEVELS` off it and inside the columns in view or `SOUND_EDGE_TILES` beyond, as a sound in view is heard): each awake bat 1, each sleeping one `AMBIENCE_ROOST_ASLEEP`, over `AMBIENCE_ROOST_BATS`, at most 1. So a colony flitting at night flutters and chitters, and by day it only stirs |
| `fall` | loop | The nearness of a waterfall: of the tiles with a fall's mist (04 § Mist), indoors or out |
| `fire` | loop | The nearness of a pyre that burns (14 § The pyre) or a harvest fire (10 § The harvest evening), or of burning tiles times their number over `AMBIENCE_FIRE_TILES`, at most 1 |
| `feast` | loop and cues | The nearness of those who sit at the midwinter feast, at the harvest evening, or at a feast for a Thane who visits (10 § The midwinter feast), times the square root of their number over `AMBIENCE_FEAST_GUESTS`, at most 1, times the evening: 1, falling over its last `AMBIENCE_FEAST_LAST_HOURS` to `AMBIENCE_FEAST_LAST`; 0 when it is over or an alarm has ended it |
| `ghost` | cues | The nearness of one of the lingering dead (10 § The lingering) while it stands somewhere, from sunset to sunrise; times `AMBIENCE_GHOST_SEEN` for one that a dwarf has seen |

- **Loops.** Each loop is a few seconds of sound made in code once, when first wanted, from a fixed seed (`platform/ambience-synth.ts`): `wind`, noise through a slowly swept band with a slow swell; `rain`, a hiss of high noise with fine drops in it; `cave`, a low, hollow room tone; `magma`, a deep rumble that throbs slowly; `fall`, a broad rush with weight under it; `fire`, a low breath that flutters, with wood cracking in it; `feast`, a few low voices that talk past one another, with no word to be made out, over the hum of a full room. Its end runs into its start, so it loops without a seam. A loop plays at its layer's level times `AMBIENCE_LOOP_GAIN`; when a level changes the loop moves to the new one over `AMBIENCE_FADE_S`, so a change of level, season, weather or place crossfades the bed; a loop at 0 stops once faded.
- **Cues.** A row whose `Plays on` is `ambient:<layer>` is a cue of that layer: while the layer's level is above 0, it plays at a random time, the wait drawn from half to one and a half of its `Cadence` divided by the level, at its row's level times the layer's times a random share from `AMBIENCE_CUE_MIN` to 1, placed at random up to `AMBIENCE_CUE_PAN` to either side; one of a thing with a place, at that place. The random draws are the presentation's own, not the simulation's. Cues come on the clock, not the game's ticks, so the bed is the same at any speed and while paused.
- **Loudness.** The ambience bus is `AMBIENCE_MASTER_GAIN × (Ambience volume / 100)²` under the master, and ducked with the world.

## State

None in the simulation. The settings store keeps `masterVolume`, `mute`, `ambience` and `ambienceVolume` beside the music's and the sounds' settings (24 § State). The buses, the loops, the samples, the gaps and the cue clocks live in the page and are lost on reload.

## Interfaces

### Events consumed (presentation subscriber)

The sound rows' `event:`, `moment:` and `done:` triggers (`03-content/sounds.md`), `EntitiesMoved` and `FluidsChanged` for 24 § Sound effects, and those of 24 § Music.

### Readers

`map` (the `outdoor` flag, fluids), `calendar` (season, daylight), `04` (`mistyTiles`, `inFall`), `05` (`burningTiles`), `06` (the weather), `08` (the wild animals: a roost's bats, § Ambience), `10` (`feasting`, `lingerers`), `14` (`pyresBurning`), `18` (`mist`, `isStealthed`, `isSpotted`), `10`, `11` and `14` for the work in view and the workshops; the entities' `Creature` species for a creature's field of a trigger (`attackerId=blood_bat`).

### Commands emitted

None.

## Player-facing behavior

Settings shows, in order: Master volume, Mute all, Music volume, Music, Sound volume, Sounds, Ambience volume, Ambience (`03-content/ui-keymap-and-screens.md` § Settings), in both display modes. Help › Keys lists the mute key under Global. Nothing plays until the player's first key press or click.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `AUDIO_DUCK_SOUNDS` | alarm, war_horn, roar, toll | The sounds that duck the music, the world and the ambience (*unmeasured*) |
| `AUDIO_DUCK_GAIN` | 0.4 | Share of their loudness the ducked buses keep (*unmeasured*) |
| `AUDIO_DUCK_HOLD_S` | 2.5 | Seconds the duck holds after a ducking sound starts (*unmeasured*) |
| `AUDIO_DUCK_RELEASE_S` | 1.5 | Seconds the ducked buses take to come back (*unmeasured*) |
| `AMBIENCE_MASTER_GAIN` | 0.5 | Loudness of the ambience at volume 100 (*unmeasured*) |
| `AMBIENCE_LOOP_GAIN` | 0.6 | A loop's loudness at its layer's level 1 (*unmeasured*) |
| `AMBIENCE_PLACE_S` | 0.5 | How often the view's place is read, seconds |
| `AMBIENCE_FADE_S` | 3 | Seconds a loop takes to reach a new level (the crossfade) (*unmeasured*) |
| `AMBIENCE_LOOP_S` | 8 | Length of a loop, seconds |
| `AMBIENCE_SAMPLE_TILES` | 4 | Stride of the tiles looked at for magma, tiles |
| `AMBIENCE_MAGMA_SHARE` | 0.05 | Share of the tiles looked at that holds magma for the full rumble (*unmeasured*) |
| `AMBIENCE_SEA_LEVEL` | 0.6 | Least magma level at the Sea of Fire (*unmeasured*) |
| `AMBIENCE_HALLS_LEVEL` | 0.35 | The cave layer's level in the dug halls, out of a cavern (*unmeasured*) |
| `AMBIENCE_CUE_MIN` | 0.4 | Least random share of a cue's loudness (*unmeasured*) |
| `AMBIENCE_CUE_PAN` | 0.7 | Farthest to the side a cue is placed (*unmeasured*) |
| `AMBIENCE_ROOST_BATS` | 4 | Roost bats in view for the `roost` layer's full level (*unmeasured*) |
| `AMBIENCE_ROOST_ASLEEP` | 0.3 | What a sleeping bat counts for in the `roost` layer (*unmeasured*) |
| `AMBIENCE_NEAR_TILES` | 24 | Tiles outside the columns in view at which a thing with a place is just not heard (*unmeasured*) |
| `AMBIENCE_NEAR_LEVELS` | 4 | Levels off the view's from which it is still heard (*unmeasured*) |
| `AMBIENCE_NEAR_LEVEL_GAIN` | 0.6 | Share of its loudness it keeps for each of them (*unmeasured*) |
| `AMBIENCE_NEAR_LOOKS` | 128 | Most tiles of falls, and of fires, looked at each time |
| `AMBIENCE_FIRE_TILES` | 6 | Burning tiles for the `fire` layer's full level (*unmeasured*) |
| `AMBIENCE_FEAST_GUESTS` | 8 | Guests at the feast for the `feast` layer's full level (*unmeasured*) |
| `AMBIENCE_FEAST_LAST_HOURS` | 3 | Hours at the evening's end over which it dies away (*unmeasured*) |
| `AMBIENCE_FEAST_LAST` | 0.25 | What is left of it at the end (*unmeasured*) |
| `AMBIENCE_GHOST_SEEN` | 0.4 | The `ghost` layer's level for one of the dead somebody has seen (*unmeasured*) |
| `AMBIENCE_MIST_HUSH` | 0.15 | What a mist night leaves of the wind, the rain, the birds and the insects (*unmeasured*) |

The defaults of the settings: Master volume 80, Mute all off, Ambience on, Ambience volume 50 (`ui-keymap-and-screens.md` § Settings).

## Extension points

- New sounds, moments, workshop sounds and ambient cues are rows of `03-content/sounds.md`.
- A new loop is a function of `platform/ambience-synth.ts` and a row of § Ambience's layer table.
- Another thing with a place is a layer of `NEAR_LAYERS` (`ui/ambience.ts`) and a row of § Ambience's layer table.
