# How the new things sound

**Date:** 2026-12-26, for the build of the 27th · **For:** T-1788 · **Read:** the event catalogue (`src/core/event-types.ts`), 26-audio.md, sounds.md, and the code that sends each event · **Heard:** nothing. The sounds were measured, not listened to; the page to listen to them is `out/t-new-sounds/index.html` in the main checkout.

Before this, no event of the raids, the ghosts, the risen dead, the mist, artifacts, the beasts, the shut-in raiders, the pyre, falls, the feast, the traveller or the duel had a sound. The rule for each choice: a sound of its own only where the player should feel something before he reads the line; an existing sound where the event is of its kind; silence for the rest.

## The table

| What happens | Events | Until now | Choice |
|---|---|---|---|
| A party sets out | `SortieLeft` | silent | **new** `horn_out`, a moment |
| It comes home whole | `SortieReturned`, all who were sent | silent | **new** `horn_home`, a moment |
| It comes home short | `SortieReturned`, someone missing | the bell for each of the dead, and nothing for the party | **new** `horn_thin`, a moment; the bell no longer tolls over it |
| Nobody comes home | `SortieLost` | the bell | the bell (`toll`), once, by its own event |
| Muster, runner, waiting, overdue, short, cancelled | `Sortie…` | silent | silence: news to read |
| Captives, ransom, grudges, places learned or sacked | `Captive…`, `Ransom…`, `Grudge…`, `Place…`, `ReprisalOwed`, `GoblinsQuiet` | silent | silence |
| A tale is told | the tale's screen | the fight's sounds alone | **new** `quill` with each line, three seconds apart at the least |
| The hall's bed under a tale | — | wrong: wind and crickets of the hall went on, though 26 says that the hall is silent | the bed fades out while a tale's fight is watched |
| A traveller at the door | `TravellerOffered` | silent | **new** `knock`, a moment |
| Raiders shut in make an offer | `RaidersOffer` | silent | `knock`: someone at a door waits for an answer |
| A guest at the door, or a Thane's rider | `GuestCame` | silent | `knock` |
| The evening for a Thane | (10 holds it as midwinter's) | silent | the `feast` layer |
| What guests do, their leaving, a guest's death | `GuestLetIn`, `GuestLine`, `GuestFeast`, `GuestGone`, `GuestDied` | silent | silence |
| The rest of the shut-in, and talk over the wall | `RaidersShutIn`, `SiegeTalk`, `RaidShutOut`, `PartyFreezing`, `LeftToFrost`, `YardLost` | silent | silence |
| The traveller let in, paying, leaving | `Traveller…` | silent | silence (one who stays has the migrants' notes) |
| Something can walk in from below | `CavernBreached` open, `CavernOpened`, `MonsterSpawned` `way`, `woke`, `came` | silent | **new** `growl`, a moment |
| A cavern seen through a breach, a word of one, the far shore | `CavernBreached` not open, `CavernHallSeen`, `CavernWord`, `FarShoreSeen` | silent | silence: a wonder, and it is quiet |
| A great beast is warned of | `ThreatWarning`, `beast` | **wrong:** a horn far off | `growl`; a beast has no horn |
| A great beast arrives | `BeastArrived` | silent | `roar` |
| Its nights, meals, marks, leaving | `Beast…` | silent | silence |
| The restless dead, the drowned, the dead king rise | `RestlessRose`, `RevenantRose` | silent | **new** `bones`, a moment, three minutes apart at the least |
| A bone-caller raises a body | `Raised` | silent | `bones`, in view |
| The dead near, stirring, falling, at rest | `RestlessNear`, `Revenant…`, `RisenFell`, `BonecallerWarned` | silent | silence |
| A ghost is near | (the lingering dead, by night) | silent | **new** `ghost`, an ambience layer; quieter once somebody has seen it |
| What ghosts do | `Lingered`, `LingererSeen`, `HabitDone`, `LaidToRest`, … | silent | silence: the layer is their sound |
| The mist | (18's mist night) | the crickets sang on | a hush: wind, rain, birds and insects fall to 15%. No sound of its own |
| The mist is announced, passes, a body surfaces | `MistGathering`, `MistPassed`, `BogBodySurfaced`, `MereQuiet` | silent | silence |
| The midwinter feast | (10's evening) | silent | **new** loop `feast` and cue `clink`, an ambience layer |
| The offer, the putting off, the line | `Midwinter…` | silent | silence |
| A pyre, and any fire | (a pyre that burns, burning tiles) | silent | **new** loop `fire`; `PyreLit` has the furnace's breath in view |
| Watching it, fearing it, the ash | `PyreWatched`, `PyreFeared`, `PyreBurnt` | silent | silence: the fire dies away |
| A waterfall | (a fall's mist) | **wrong:** a bubble every 1.4 s for as long as it was in view | **new** loop `fall`; its water bubbles no more |
| People look at it, or at a view | `FallWatched`, `ViewWatched` | silent | silence |
| Gates, bridges, floodgates | `MechanismToggled` | silent | `engine_set`, the creak of a catapult wound, in view |
| Levers and plates | `MechanismTriggered`, `LeverIdle` | silent | silence: what they move is heard |
| Magma let loose | `MagmaLoose` | a hiss, in view only | `magma`, as a moment |
| The duel | `CaptainCalls` | silent | `war_horn` |
| Its end | `CaptainAnswered` | silent | silence: its blows are heard |
| An artifact is finished | `ArtifactMade` | a bright note, in view only | `crafted`, as a moment |
| Ideas, bearers, hums, losses | `Inspiration…`, `Artifact…`, `BearerSet` | silent | silence |
| Blows on a door | `DoorBreakAttempt` | silent | `stone_thud`, in view, in game time |
| A door or a building broken | `DoorBroken`, `OutdoorWrecked` `broken`, `torn_down` | silent | `timber_fall`, in view |
| A blast | `Blasted` | silent | `wall_break`, in view |
| A picklock, a tunnel heard | `LockPickHeard`, `TunnelHeard`, `TunnelClose` | silent, though the log says they are heard | `chisel` and `dug`, quietly, in view |
| A thief comes | `RaidArrived`, `thief` | **wrong:** the war horn, over everything, for one who "comes unseen" | silence |
| A foe that hides steps onto the map | `HostileSpawned` | **wrong:** a cry in view gave it away | silence while nobody has seen it |
| A merchant or a guest dies | `CreatureDied` | **wrong:** the bell of the hall's own dead | silence beyond the fall in view |
| Animals' habits, herds, vermin, hearts and harts | `HabitActed`, `Herd…`, `Vermin…`, `Hart…` | silent | silence |
| The hearth carried, wakes, names read, whims | `EmbersLifted`, `HearthMoved`, `WakeHeld`, `NamesRead`, `Whim…` | silent | silence |
| Lightning, a cave-in, spells | `LightningStrike`, `ConstructionCollapsed`, `SpellCast`, … | silent | left: older than this week, and nobody missed them |

Twelve new sounds: nine recipes (`horn_out`, `horn_home`, `horn_thin`, `knock`, `growl`, `bones`, `quill`, `clink`, `ghost`) and three loops (`fall`, `fire`, `feast`).

## An old fault found by measuring

A sound that rings longer than 2.5 seconds was cut off there within 5 ms. The bell for a dead dwarf was still at 18 dB under its peak at the cut, the war horn at 23, the alarm at 29: a click at the end of each. They now fade over the last 0.4 s (45, 49 and 55 dB under the peak by then).

## The measures

Rendered in Chrome with an `OfflineAudioContext` through the game's own mixer (`WebAudioSynth`) at the default volumes, 48 kHz. *Loudness* is the RMS of the loudest 0.4 s, in dB under full scale; *over 5 kHz* the share of the energy there. The old sounds are in italics.

| Sound | Heard for | Peak | Loudness | Centre of the pitch | Over 5 kHz |
|---|---|---|---|---|---|
| *`war_horn`* | 2.4 s | -25 | -34 | 199 Hz | 0 |
| *`distant_horn`* | 2.3 s | -30 | -37 | 239 Hz | 0 |
| *`migrants`* | 1.6 s | -28 | -36 | 1001 Hz | 0 |
| *`toll`* | 2.4 s | -26 | -35 | 316 Hz | 0 |
| `horn_out` | 2.2 s | -28 | -38 | 299 Hz | 0 |
| `horn_home` | 2.4 s | -27 | -35 | 297 Hz | 0 |
| `horn_thin` | 2.4 s | -31 | -39 | 287 Hz | 0 |
| *`haul_drop`* | 0.2 s | -28 | -43 | 106 Hz | 0 |
| `knock` | 0.8 s | -27 | -41 | 171 Hz | 0 |
| *`roar`* | 1.8 s | -25 | -36 | 118 Hz | 0 |
| `growl` | 2.1 s | -28 | -38 | 125 Hz | 0 |
| *`engine_set`* | 0.6 s | -29 | -42 | 291 Hz | 0 |
| `bones` | 0.6 s | -29 | -46 | 1149 Hz | 1% |
| *`click`* | 0.04 s | -34 | -58 | 1835 Hz | 0 |
| `quill` | 0.7 s | -37 | -52 | 3430 Hz | 14% |
| *`drip`* | 0.1 s | -35 | -52 | 1969 Hz | 0 |
| *`bird`* | 0.4 s | -37 | -48 | 3733 Hz | 0 |
| `clink` | 0.3 s | -42 | -58 | 2105 Hz | 0 |
| `ghost` | 2.2 s | -37 | -44 | 324 Hz | 0 |
| *`wind`* | loop | -30 | -42 | 1587 Hz | 6% |
| *`rain`* | loop | -30 | -48 | 10226 Hz | 72% |
| *`cave`* | loop | -31 | -41 | 52 Hz | 0 |
| `fall` | loop | -31 | -43 | 1779 Hz | 9% |
| `fire` | loop | -30 | -43 | 282 Hz | 0 |
| `feast` | loop | -30 | -44 | 425 Hz | 0 |

No sample clips. In the spectrograms every new sound swells or strikes and dies away; none ends at a wall. The first growl had 98% of its energy under 150 Hz, where a laptop has no voice, and was moved up to the roar's height; the first quill was harsh (30% over 5 kHz) and was brought down; the first fire was only noise, and now one sees the wood crack.

The *rain* is the harshest sound in the game by far. It is old and quiet and was left.

A loop is made when it is first heard: 51 to 92 ms once in a session, as the old ones (57 and 58).

## Not checked

Nobody has heard any of it. Whether the feast sounds like people and the ghost like somebody is for ears. Not measured: how the mix stands under music, and at what rate the sounds come in a long game.
