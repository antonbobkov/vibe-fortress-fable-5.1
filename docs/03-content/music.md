# Music

**Owner:** content (`instruments`, `tunes`) · **Depends on:** [`../02-systems/24-ui-and-input.md`](../02-systems/24-ui-and-input.md) § Music

The music is synthesized while it plays: each instrument is an oscillator shaped by an envelope, a low-pass filter and a share of a small cave reverb, and each tune is note data. There are no audio files. Every tune here was written for Deepholm; none is transcribed or adapted from another game or from any copyrighted piece. A traditional public-domain tune may be added only with its source named in its `Source` cell. `npm run music:render -- <out-dir> [tune-id ...]` renders tunes to WAV files with the same instrument model, to listen to them offline.

## Instruments

`Wave` is `sine`, `triangle` or `sawtooth`. A note rises to its peak in `Attack`, falls to `Sustain` (a share of the peak) in `Decay`, holds until the note ends and fades out in `Release`. `Level` is the peak loudness before the music volume. `Filter` is the cut-off of a gentle low-pass filter; a `sawtooth` instrument is filtered at 2000 Hz or below, so that no instrument sounds harsh. `Detune` plays a second oscillator that many cents apart, for a soft chorus (0: one oscillator). `Reverb` is the share sent to the reverb.

| id | name | Wave | Attack (ms) | Decay (ms) | Sustain (%) | Release (ms) | Level (%) | Filter (Hz) | Detune (cents) | Reverb (%) |
|---|---|---|---|---|---|---|---|---|---|---|
| `harp` | stone harp | triangle | 4 | 1400 | 0 | 600 | 50 | 3000 | 0 | 35 |
| `lyre` | low lyre | triangle | 6 | 1100 | 0 | 500 | 28 | 2200 | 0 | 35 |
| `flute` | bone flute | sine | 90 | 300 | 70 | 400 | 34 | 4000 | 0 | 40 |
| `drone` | bellows drone | sawtooth | 1500 | 1000 | 80 | 2000 | 12 | 700 | 6 | 30 |
| `pad` | hall choir | triangle | 1200 | 800 | 75 | 1800 | 18 | 1800 | 5 | 50 |
| `bell` | anvil bell | sine | 2 | 2200 | 0 | 900 | 24 | 6000 | 0 | 45 |
| `bass` | low string | triangle | 10 | 900 | 30 | 400 | 40 | 900 | 0 | 15 |
| `drum` | deep drum | sine | 3 | 380 | 0 | 200 | 55 | 400 | 0 | 20 |
| `horn` | deep horn | sawtooth | 40 | 300 | 60 | 350 | 20 | 1600 | 8 | 30 |
| `fiddle` | cave fiddle | sawtooth | 50 | 400 | 70 | 220 | 13 | 1500 | 4 | 30 |
| `viol` | deep viol | sawtooth | 140 | 600 | 80 | 450 | 18 | 900 | 5 | 35 |
| `tabor` | hand drum | sine | 2 | 160 | 0 | 90 | 40 | 1200 | 0 | 15 |

## Tunes

`Role` says when a tune plays (24 § Music): `deep_intro` under the deep intro and `intro` under the hall intro (the Intro style setting), once; `menu` on the screens before a fortress, `fortress` in turn while a fortress runs, `tense` while the hearth alert or a siege stands, `victory` once when the danger ends with a siege beaten, `lament` as the next fortress piece after a dwarf of the fortress dies, `festival` as the next fortress piece after spring begins, `deep` in place of a fortress piece while the view is deep under the mountain, and `winter` in place of one in winter. `Tempo` is steps per minute; a step is the unit of the scores below (an eighth note in all of these).

| id | name | Role | Tempo (steps/min) | Mode | Source |
|---|---|---|---|---|---|
| `out_of_the_hold` | Out of the Hold | intro | 168 | G major | original |
| `hall_beneath` | The Hall Beneath | menu | 132 | D dorian | original |
| `deep_lantern` | Lantern in the Deep | fortress | 104 | A minor pentatonic | original |
| `stone_and_water` | Stone and Still Water | fortress | 96 | G major pentatonic | original |
| `forge_at_rest` | The Forge at Rest | fortress | 116 | D dorian | original |
| `long_winter` | The Long Winter Hall | fortress | 80 | E aeolian | original |
| `hearth_holds` | The Hearth Holds | tense | 168 | E phrygian | original |
| `the_deep_answers` | The Deep Answers | deep_intro | 240 | A phrygian | original |
| `songs_under_stone` | Songs Under Stone | menu | 120 | G aeolian | original |
| `pick_and_hammer` | Pick and Hammer | fortress | 132 | D mixolydian | original |
| `stone_haulers` | The Stone-Haulers | fortress | 112 | E dorian | original |
| `ale_kettle_jig` | The Ale-Kettle Jig | fortress | 252 | D major | original |
| `glowmoss` | Where the Glowmoss Grows | fortress | 120 | F lydian | original |
| `lamps_of_home` | The Lamps of Home | fortress | 150 | Bb major | original |
| `drums_at_the_gate` | Drums at the Gate | tense | 176 | C harmonic minor | original |
| `hold_the_breach` | Hold the Breach | tense | 168 | D phrygian | original |
| `the_gate_holds` | The Gate Holds | victory | 160 | C major | original |
| `the_empty_seat` | The Empty Seat | lament | 100 | D minor | original |
| `the_quiet_shift` | The Quiet Shift | fortress | 108 | A major pentatonic | original |
| `the_lightless_reach` | The Lightless Reach | deep | 72 | B phrygian | original |
| `snow_on_the_crags` | Snow on the Crags | winter | 92 | F# aeolian | original |
| `first_thaw_reel` | The First Thaw Reel | festival | 232 | A mixolydian | original |

## Scores

One table per tune, under its id. Each voice is played by one instrument; a voice's rows run on one after another, and every voice of a tune has the same length. A score is a list of tokens separated by spaces:

- a pitch is a letter `A`–`G`, an optional `#` (sharp) or `b` (flat) and an octave `0`–`8` (`A4` is 440 Hz);
- pitches joined by `+` sound together (`D3+A3`);
- `.` is a rest;
- `*n` after a pitch, a chord or a rest makes it last `n` steps (1 to 64); without it, one step.

### out_of_the_hold

The intro's piece, 120 steps (about 43 seconds and the tail), laid against its four scenes: bars 1 to 3 the hold, bars 4 to 8 the road (footsteps on the drum, the rabbit's scatter of notes in bar 6, the deer's one long note in bar 7), bars 9 to 12 the mountain (the pick strikes on the drum and the bell, then the spark), bars 13 to 15 the title.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `.*8 B4*2 D5*2 G5*3 F#5 E5*2 D5 C5 A4*2 D5*2` |
| 1 | flute | `G5*2 F#5 G5 B5*2 A5*2 E5*2 G5*2 E5*2 C5*2 A4 B4 C#5 D5 E5 F#5 G5 A5 D5*6 .*2 B4 D5 G5 B5 A5*2 F#5*2` |
| 1 | flute | `.*8 .*4 A4*2 B4*2 .*8 .*4 D5 F#5 A5 B5` |
| 1 | flute | `D5*2 G5*2 B5*4 E5*2 G5*2 C6*2 B5 A5 D5*2 B4*2 G5*4` |
| 2 | harp | `G3 D4 B3 D4 G3 D4 B3 D4 E3 B3 G3 B3 E3 B3 G3 B3 C3 G3 E3 G3 D3 A3 F#3 A3` |
| 2 | harp | `. B3+D4 . B3+D4 . B3+D4 . B3+D4 . C4+E4 . C4+E4 . C4+E4 . C4+E4 . F#3+A3 .*6 . G3+B3 .*3 G3+B3 .*2 . D4+F#4 . D4+A4 . D4+F#4 . D4+A4` |
| 2 | harp | `E3*2 B3*2 G3*2 B3*2 A3 E4 C4 E4 D3 A3 F#3 A3 D3+A3 .*3 D3+A3 .*3 D3 A3 D4 F#4 A4 D5 F#5 A5` |
| 2 | harp | `G3 D4 G4 B4 D5 B4 G4 D4 C4 G4 E5 G4 D4 A4 F#5 A4 G3 D4 G4 B4 D5*4` |
| 3 | bass | `.*8 E2*4 B2*4 C2*4 D2*4` |
| 3 | bass | `G2*2 D3*2 G2*2 D3*2 C3*2 G2*2 C3*2 G2*2 D2*2 A2*2 .*4 G2*4 .*4 D2*2 A2*2 D3*2 A2*2` |
| 3 | bass | `E2*8 A2*4 D2*4 D2*2 .*2 D2*2 .*2 D2*2 A2*2 D3*2 A2*2` |
| 3 | bass | `G2*4 D3*4 C3*4 D3*4 G2*8` |
| 4 | drum | `.*24` |
| 4 | drum | `D2 . D2 . D2 . D2 . D2 . D2 . D2 . D2 . D2 . D2 .*5 D2 .*3 D2 .*3 D2 . D2 . D2 . D2 D2` |
| 4 | drum | `.*16 E2 .*3 E2 .*3 E2 . E2 . E2 E2 E2 .` |
| 4 | drum | `G2 .*7 .*8 .*8` |
| 5 | bell | `.*24` |
| 5 | bell | `.*16 A6 .*23` |
| 5 | bell | `.*16 D6 .*3 D6 .*3 .*5 F#6 A6 D7` |
| 5 | bell | `G4+D5+G5*8 C6 .*3 D6 .*3 G6*8` |
| 6 | pad | `.*24` |
| 6 | pad | `.*40` |
| 6 | pad | `.*32` |
| 6 | pad | `G2+D3+G3+B3*8 C3+G3+C4+E4*4 D3+A3+D4+F#4*4 G2+D3+G3+B3*8` |

### hall_beneath

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `D5*3 E5 F5*2 A5*2 G5*4 E5*2 D5*2 C5*3 D5 E5*2 G5*2 F5*6 .*2` |
| 1 | flute | `A5*3 G5 F5*2 E5*2 D5*2 E5*2 C5*4 D5*2 F5*2 E5*2 C5*2 D5*8` |
| 1 | flute | `.*2 A4*2 D5*2 E5*2 F5*3 G5 A5*4 C6*2 B5*2 A5*2 G5*2 A5*8` |
| 1 | flute | `G5*3 F5 E5*2 D5*2 C5*2 E5*2 G5*4 F5*2 E5*2 D5*2 C5*2 D5*8` |
| 2 | lyre | `D3 A3 D4 F4 A4 F4 D4 A3 C3 G3 C4 E4 G4 E4 C4 G3 C3 G3 C4 E4 G4 E4 C4 G3 F2 C3 F3 A3 C4 A3 F3 C3` |
| 2 | lyre | `A2 E3 A3 C4 E4 C4 A3 E3 C3 G3 C4 E4 G4 E4 C4 G3 D3 A3 D4 F4 A4 F4 D4 A3 D3 A3 D4 F4 A4 F4 D4 A3` |
| 2 | lyre | `D3 A3 D4 F4 A4 F4 D4 A3 F2 C3 F3 A3 C4 A3 F3 C3 G2 D3 G3 B3 D4 B3 G3 D3 A2 E3 A3 C4 E4 C4 A3 E3` |
| 2 | lyre | `G2 D3 G3 B3 D4 B3 G3 D3 C3 G3 C4 E4 G4 E4 C4 G3 F2 C3 F3 A3 C4 A3 F3 C3 D3+A3+D4*8` |
| 3 | drone | `D2+A2*64 D2+A2*64` |

### deep_lantern

| Voice | Instrument | Notes |
|---|---|---|
| 1 | harp | `E4*2 G4*2 A4*4 G4*2 E4*2 D4*4 C4*2 D4*2 E4*2 G4*2 A4*8` |
| 1 | harp | `C5*2 A4*2 G4*2 E4*2 G4*3 A4 G4*2 E4*2 D4*2 C4*2 D4*2 E4*2 E4*8` |
| 1 | harp | `A4*2 C5*2 D5*4 E5*2 D5*2 C5*4 A4*2 G4*2 A4*2 C5*2 D5*8` |
| 1 | harp | `E5*3 D5 C5*2 A4*2 G4*2 A4*2 C5*4 D4*2 E4*2 G4*2 E4*2 A3*8` |
| 2 | pad | `A2+E3+A3+C4*8 G2+D3+G3+B3*8 C3+G3+C4+E4*8 A2+E3+A3+C4*8` |
| 2 | pad | `A2+E3+A3+C4*8 E2+B2+E3+G3*8 D3+A3+D4+F4*8 E2+B2+E3+G3*8` |
| 2 | pad | `A2+E3+A3+C4*8 C3+G3+C4+E4*8 A2+E3+A3+C4*8 D3+A3+D4+F4*8` |
| 2 | pad | `A2+E3+A3+C4*8 C3+G3+C4+E4*8 G2+D3+G3+B3*8 A2+E3+A3+C4*8` |

### stone_and_water

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `.*4 D5*2 E5*2 G5*4 E5*2 D5*2 B4*6 A4*2 G4*8` |
| 1 | flute | `.*2 B4*2 D5*2 E5*2 D5*3 B4 A4*4 B4*2 A4*2 G4*2 E4*2 D4*8` |
| 1 | flute | `.*2 G4*2 A4*2 B4*2 D5*4 E5*2 G5*2 A5*4 G5*2 E5*2 D5*8` |
| 1 | flute | `E5*2 D5*2 B4*2 A4*2 G4*3 A4 B4*4 A4*2 G4*2 E4*2 D4*2 G4*8` |
| 2 | lyre | `G2 D3 G3 B3 D4 B3 G3 D3 E2 B2 E3 G3 B3 G3 E3 B2 G2 D3 G3 B3 D4 B3 G3 D3 C3 G3 C4 E4 G4 E4 C4 G3` |
| 2 | lyre | `G2 D3 G3 B3 D4 B3 G3 D3 D3 A3 D4 F#4 A4 F#4 D4 A3 E2 B2 E3 G3 B3 G3 E3 B2 D3 A3 D4 F#4 A4 F#4 D4 A3` |
| 2 | lyre | `G2 D3 G3 B3 D4 B3 G3 D3 E2 B2 E3 G3 B3 G3 E3 B2 A2 E3 A3 C4 E4 C4 A3 E3 D3 A3 D4 F#4 A4 F#4 D4 A3` |
| 2 | lyre | `E2 B2 E3 G3 B3 G3 E3 B2 C3 G3 C4 E4 G4 E4 C4 G3 D3 A3 D4 F#4 A4 F#4 D4 A3 G2+D3+G3*8` |
| 3 | drone | `G2+D3*64 G2+D3*64` |

### forge_at_rest

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `.*8 .*8 A4*3 G4 E4*2 G4*2 A4*6 .*2` |
| 1 | flute | `B4*3 A4 G4*2 D5*2 A4*6 .*2 G4*2 E4*2 C5*2 B4*2 D4*6 .*2` |
| 1 | flute | `F4*2 G4*2 A4*2 C5*2 D5*3 C5 B4*2 G4*2 E5*3 D5 C5*2 G4*2 A4*6 .*2` |
| 1 | flute | `C5*2 A4*2 F4*2 A4*2 B4*3 A4 G4*2 B4*2 C5*2 E5*2 D5*2 C5*2 D5*8` |
| 2 | bass | `D2*3 A2 C3*2 A2*2 D2*3 A2 C3*2 A2*2 C2*3 G2 E3*2 G2*2 D2*3 A2 C3*2 A2*2` |
| 2 | bass | `G2*3 D3 B2*2 D3*2 D2*3 A2 C3*2 A2*2 C2*3 G2 E3*2 G2*2 D2*3 A2 C3*2 A2*2` |
| 2 | bass | `D2*3 A2 C3*2 A2*2 G2*3 D3 B2*2 D3*2 C2*3 G2 E3*2 G2*2 D2*3 A2 C3*2 A2*2` |
| 2 | bass | `F2*3 C3 A2*2 C3*2 G2*3 D3 B2*2 D3*2 C2*3 G2 E3*2 G2*2 D2+A2*8` |
| 3 | bell | `.*24 D6*8 .*24 A5*8 .*24 D6*8 .*24 D6*8` |

### long_winter

| Voice | Instrument | Notes |
|---|---|---|
| 1 | bell | `B4*4 G4*4 E5*6 .*2 E5*4 D5*4 C5*6 .*2 B4*4 D5*4 G4*6 .*2 A4*4 F#4*4 D5*6 .*2` |
| 1 | bell | `C5*4 E5*4 A4*6 .*2 G4*4 C5*4 E5*6 .*2 D5*4 B4*4 F#4*6 .*2 G4*4 F#4*4 E4*8` |
| 2 | harp | `E2*2 B2*2 E3*2 G3*2 B3*2 G3*2 E3*2 B2*2 C2*2 G2*2 C3*2 E3*2 G3*2 E3*2 C3*2 G2*2` |
| 2 | harp | `G2*2 D3*2 G3*2 B3*2 D4*2 B3*2 G3*2 D3*2 D2*2 A2*2 D3*2 F#3*2 A3*2 F#3*2 D3*2 A2*2` |
| 2 | harp | `A2*2 E3*2 A3*2 C4*2 E4*2 C4*2 A3*2 E3*2 C2*2 G2*2 C3*2 E3*2 G3*2 E3*2 C3*2 G2*2` |
| 2 | harp | `B1*2 F#2*2 B2*2 D3*2 F#3*2 D3*2 B2*2 F#2*2 E2*2 B2*2 E3*2 G3*2 B3*8` |
| 3 | pad | `E3+G3+B3*16 C3+G3+E4*16 G2+D3+B3*16 D3+F#3+A3*16` |
| 3 | pad | `A2+E3+C4*16 C3+G3+E4*16 B2+F#3+D4*16 E3+G3+B3*16` |

### hearth_holds

| Voice | Instrument | Notes |
|---|---|---|
| 1 | drum | `E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2 E2` |
| 1 | drum | `E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2 E2` |
| 1 | drum | `E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2 E2` |
| 1 | drum | `E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2*2 E2*3 E2*3 E2 E2` |
| 2 | bass | `E3*2 F3*2 E3*2 .*2 E3*2 F3*2 G3*2 F3*2 E3*2 F3*2 E3*2 .*2 E3*2 F3*2 G3*2 F3*2` |
| 2 | bass | `F2*2 G2*2 F2*2 .*2 F2*2 G2*2 A2*2 G2*2 E3*2 F3*2 E3*2 .*2 E3*2 F3*2 G3*2 F3*2` |
| 2 | bass | `D3*2 E3*2 D3*2 .*2 D3*2 E3*2 F3*2 E3*2 C3*2 D3*2 C3*2 .*2 C3*2 D3*2 E3*2 D3*2` |
| 2 | bass | `F2*2 G2*2 F2*2 .*2 F2*2 G2*2 A2*2 G2*2 E3*2 F3*2 E3*2 .*2 E3*8` |
| 3 | pad | `E3+B3*16 E3+B3*16 F3+C4*16 E3+B3*16 D3+A3*16 C3+G3*16 F3+C4*16 E3+B3*16` |
| 4 | flute | `.*16 .*16 A4*6 G4*2 F4*8 E4*6 F4*2 E4*8` |
| 4 | flute | `F4*4 A4*4 G4*4 F4*4 E4*6 D4*2 C4*8 F4*4 G4*4 A4*4 C5*4 B4*4 A4*2 F4*2 E4*8` |

### the_deep_answers

The deep intro's piece, 162 steps (40.5 seconds and the tail), laid against the deep intro from the moment it starts, `MUSIC_CHANGE_GAP_S` after the intro opens: a heartbeat on the drum and the lantern's swing on the harp for the descent, with a thump where the dwarf lands; the drone alone and three falling notes on the flute for the drink; a clashing drone under the static; a blow on the drum, the bell and the horn as the eye opens, and two quick notes on the flute when it blinks; driving drums, a stamping bass and rolling harp for the torrent; a climb on the bass and the horn as the silhouette rises; and on the strike the whole piece in one hit, which opens into A major for the title.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | drum | `A1 .*2 A1 .*4 A1 .*2 A1 .*2 E2+A1 A1 .*2 A1*2 .*20 A1 .*7 A1 .*7 A1+E2 .*3 A1 .*3 A1 . A1 .*5 A1 .*3` |
| 1 | drum | `A1 . A1 . A1 .*3 A1 A1 A1+E2 A1 A1 E2 A1 A1 E2 A1 A1 A1 E2 A1 A1 A1 E2 E2 A1 A1 E2 A1 A1 A1 E2 A1 A1` |
| 1 | drum | `A1 E2 A1 A1 E2 E2 E2 A1 A1 A1 A1 A1 E2 E2 A1+E2*2 .*2 A1 .*3 A1 .*7 A1 .*7 A1 .*3 A1 .*3 A1+E2*5` |
| 2 | bass | `A1*8 Bb1*8 A1*4 A1*8 .*12 A1*8 Bb1*8 A1*4 A1 A1 E2 A1 Bb1*4 A1*4 G1*4 A1 A1 E2 A1 Bb1*2 C2*2 Bb1*2` |
| 2 | bass | `A1 A1 A2 A1 Bb1 Bb1 Bb2 Bb1 A1 A1 A2 A1 G1 G1 G2 G1 A1 A1 A2 A1 Bb1 Bb1 Bb2 Bb1 C2 C2 C3 C2 D2 D2 E2` |
| 2 | bass | `E2 E2 E2 F2 F2 G2 G#2 G#2 A1*8 E2*8 F2*4 G2*4 A1*13` |
| 3 | drone | `A1+E2*20 A1+E2*20 A1+Bb1*16 A1+E2*30 A1+E2*16 Bb1+F2*8 C2+G2*8 E2+B2*7 A1+E2*37` |
| 4 | harp | `A4 . E5 . A4 . F5 . A4 . E5 . A4 . F5 . A4 . C5 . .*20 .*16 .*30 A3 E4 A4 C5 E5 C5 A4 E4 Bb3 F4 Bb4` |
| 4 | harp | `D5 F5 D5 Bb4 F4 A3 E4 A4 C5 E5 C5 A4 E4 C4 G4 C5 E5 G5 E5 C5 G4 .*7 .*4 A3 C#4 E4 A4 C#5 E5 A5 C#6` |
| 4 | harp | `E6 .*24` |
| 5 | flute | `.*20 .*2 E5*2 D5*2 C5*4 .*2 B4*2 .*6 .*16 .*12 Bb5*6 A5*4 .*2 E6 C6 .*4 .*8 A5*4 G5*2 F5*2 E5*8 F5*4` |
| 5 | flute | `G5*4 .*7 .*8 E5*4 A5*4 C#6*8 B5*4 A5*9` |
| 6 | bell | `.*20 .*20 .*16 A6*4 .*8 E6 .*5 .*6 Bb6 F6 .*4 A5+E6+A6*4 .*28 .*7 A5+E6+A6*8 .*29` |
| 7 | pad | `.*20 A2+E3+C4*20 A2+Bb2+E3*16 A2+E3+A3*16 Bb2+F3+Bb3*14 A2+E3+C4*16 F2+C3+A3*8 G2+D3+B3*8` |
| 7 | pad | `E3+G#3+B3*7 A2+E3+A3+C#4*37` |
| 8 | horn | `.*20 .*20 .*16 A2+E3*4 .*26 A2+E3+A3*6 .*10 F2+C3+F3*4 .*4 G2+D3+G3*4 .*4 E3 E3 E3 G#3 G#3 B3 B3` |
| 8 | horn | `A2+E3+A3+C#4*4 .*4 A3+E4*4 .*4 A3+C#4+E4*8 .*13` |

### pick_and_hammer

A work song: the horn calls and the flute answers, over a hammer on the drum, a knock on the hand drum and a clink on the anvil bell.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | horn | `.*16` |
| 1 | horn | `A3*2 A3 B3 C4*2 A3*2 G3*2 E3*2 D3*4 .*8 .*8 A3*2 A3 B3 C4*2 D4*2 C4*2 B3*2 G3*4 .*8 .*8` |
| 1 | horn | `A3*2 A3 B3 C4*2 A3*2 G3*2 E3*2 D3*4 D3*8 C3*4 D3*4 A3*2 A3 B3 C4*2 D4*2 E4*2 D4*2 B3*4 E3*8 C3*4 D3*4` |
| 1 | horn | `G3*4 D4*4 B3*8 A3*4 E4*4 C4*8 G3*4 C4*4 E4*8 F#3*4 A3*4 D4*4 C4*4` |
| 1 | horn | `A3*2 A3 B3 C4*2 A3*2 G3*2 E3*2 D3*4 D3*8 C3*4 D3*4 A3*2 A3 B3 C4*2 D4*2 E4*2 D4*2 B3*4 E3*8 C3*4 D3*4` |
| 1 | horn | `D3+A3*8` |
| 2 | flute | `.*16` |
| 2 | flute | `.*8 .*8 .*2 F#5 G5 A5*2 F#5*2 E5*2 C5*2 D5*4 .*8 .*8 .*2 B4 C5 D5*2 E5*2 C5*2 E5 C5 D5*4` |
| 2 | flute | `.*8 .*8 .*2 F#5 G5 A5*2 B5 A5 G5 E5 C5 E5 D5*4 .*8 .*8 .*2 B4 C5 D5 E5 F#5 G5 A5*2 G5 E5 D5*4` |
| 2 | flute | `B4*3 A4 G4*2 B4*2 D5*4 B4*4 C5*3 B4 A4*2 C5*2 E5*4 C5*4 E5*2 D5 C5 G4*2 C5*2 E5*2 G5*2 E5*4 F#5*2 E5 D5 A4*2 D5*2 C5*2 B4*2 A4*4` |
| 2 | flute | `.*8 .*8 .*2 F#5 G5 A5*2 F#5*2 E5*2 C5*2 D5*4 .*8 .*8 .*2 B4 C5 D5*2 E5*2 C5*2 E5 C5 D5*4` |
| 2 | flute | `D5*8` |
| 3 | bass | `D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2` |
| 3 | bass | `D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2 C2*3 C2 D2*3 D2 G2*3 G2 D3*2 G2*2 G2*3 G2 D3*2 G2*2 E2*3 E2 B2*2 E2*2 C2*3 C2 D2*3 D2` |
| 3 | bass | `D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2 C2*3 C2 D2*3 D2 G2*3 G2 D3*2 G2*2 G2*3 G2 D3*2 G2*2 E2*3 E2 B2*2 E2*2 C2*3 C2 D2*3 D2` |
| 3 | bass | `G2*3 G2 D3*2 G2*2 G2*3 G2 D3*2 G2*2 A2*3 A2 E3*2 A2*2 A2*3 A2 E3*2 A2*2 C2*3 C2 G2*2 C2*2 C2*3 C2 G2*2 C2*2 D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2` |
| 3 | bass | `D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2 D2*3 D2 A2*2 D2*2 C2*3 C2 D2*3 D2 G2*3 G2 D3*2 G2*2 G2*3 G2 D3*2 G2*2 E2*3 E2 B2*2 E2*2 C2*3 C2 D2*3 D2` |
| 3 | bass | `D2*8` |
| 4 | drum | `D2 .*3 D2 .*3 D2 .*3 D2 .*3` |
| 4 | drum | `D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2` |
| 4 | drum | `D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2` |
| 4 | drum | `D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2` |
| 4 | drum | `D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 .*3 D2 . D2 D2` |
| 4 | drum | `D2 .*7` |
| 5 | tabor | `.*2 A3 .*3 A3 . .*2 A3 .*3 A3 .` |
| 5 | tabor | `.*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 .` |
| 5 | tabor | `.*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 .` |
| 5 | tabor | `.*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 .` |
| 5 | tabor | `.*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 . .*2 A3 .*3 A3 .` |
| 5 | tabor | `.*8` |
| 6 | pad | `.*16` |
| 6 | pad | `.*64` |
| 6 | pad | `D3+F#3+A3*8 D3+F#3+A3*8 D3+F#3+A3*8 C3+E3+G3*4 D3+F#3+A3*4 G3+B3+D4*8 G3+B3+D4*8 E3+G3+B3*8 C3+E3+G3*4 D3+F#3+A3*4` |
| 6 | pad | `G3+B3+D4*8 G3+B3+D4*8 A3+C4+E4*8 A3+C4+E4*8 C3+E3+G3*8 C3+E3+G3*8 D3+F#3+A3*8 D3+F#3+A3*8` |
| 6 | pad | `D3+F#3+A3*8 D3+F#3+A3*8 D3+F#3+A3*8 C3+E3+G3*4 D3+F#3+A3*4 G3+B3+D4*8 G3+B3+D4*8 E3+G3+B3*8 C3+E3+G3*4 D3+F#3+A3*4` |
| 6 | pad | `D3+F#3+A3+D4*8` |
| 7 | bell | `.*16` |
| 7 | bell | `.*64` |
| 7 | bell | `.*6 D6 . .*8 .*6 D6 . .*8 .*6 D6 . .*8 .*6 D6 . .*8` |
| 7 | bell | `.*64` |
| 7 | bell | `.*6 D6 . .*8 .*6 D6 . .*8 .*6 D6 . .*8 .*6 D6 . .*8` |
| 7 | bell | `D6*8` |

### stone_haulers

A hauling song in E dorian: the viol calls low, the horn answers, then the flute; a heave on the drum and a "ho" on the hand drum.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | viol | `.*16` |
| 1 | viol | `E3*2 G3*2 B3*3 A3 G3*2 F#3*2 E3*4 .*8 .*8 B3*2 D4*2 E4*3 D4 F#4*2 E4*2 D4*4 .*8 .*8` |
| 1 | viol | `E3*2 G3*2 B3*3 A3 G3*2 F#3*2 E3*4 .*8 .*8 B3*2 D4*2 E4*3 D4 F#4*2 E4*2 D4*4 .*8 .*8` |
| 1 | viol | `G3*4 B3*4 A3*4 F#3*4 B3*4 D4*4 C#4*4 E4*4` |
| 1 | viol | `E3*2 G3*2 B3*3 A3 G3*2 F#3*2 E3*4 .*8 .*8 B3*2 D4*2 E4*3 D4 F#4*2 E4*2 D4*4 .*8 .*8` |
| 1 | viol | `E3*16` |
| 2 | horn | `.*16` |
| 2 | horn | `.*8 .*8 C#4*3 B3 A3*2 E3*2 G3*2 F#3*2 E3*4 .*8 .*8 C#4*3 D4 E4*2 C#4*2 B3*2 A3*2 E3*4` |
| 2 | horn | `E3*8 E3*8 .*8 .*8 E3*8 D3*8 .*8 .*8` |
| 2 | horn | `.*32` |
| 2 | horn | `.*8 .*8 C#4*3 B3 A3*2 E3*2 G3*2 F#3*2 E3*4 .*8 .*8 C#4*3 D4 E4*2 C#4*2 B3*2 A3*2 E3*4` |
| 2 | horn | `E3+B3*16` |
| 3 | flute | `.*16` |
| 3 | flute | `.*64` |
| 3 | flute | `.*8 .*8 C#5*3 B4 A4*2 E4*2 G4*2 F#4*2 E4*4 .*8 .*8 C#5*3 D5 E5*2 C#5*2 B4*2 A4*2 E4*4` |
| 3 | flute | `B4*3 D5 G5*4 F#5*3 E5 D5*4 D5*2 C#5*2 B4*2 F#4*2 A4*2 B4*2 C#5*2 E5*2` |
| 3 | flute | `.*8 .*8 C#5*3 B4 A4*2 E4*2 G4*2 F#4*2 E4*4 .*8 .*8 C#5*3 D5 E5*2 C#5*2 B4*2 A4*2 E4*4` |
| 3 | flute | `B4*8 E5*8` |
| 4 | bass | `E2*4 B2*4 E2*4 B2*4` |
| 4 | bass | `E2*4 B2*4 E2*4 B2*4 A2*4 E3*4 E2*4 B2*4 E2*4 B2*4 D3*4 A3*4 A2*4 E3*4 E2*4 B2*4` |
| 4 | bass | `E2*4 B2*4 E2*4 B2*4 A2*4 E3*4 E2*4 B2*4 E2*4 B2*4 D3*4 A3*4 A2*4 E3*4 E2*4 B2*4` |
| 4 | bass | `G2*4 D3*4 D3*4 A3*4 B2*4 F#3*4 A2*4 E3*4` |
| 4 | bass | `E2*4 B2*4 E2*4 B2*4 A2*4 E3*4 E2*4 B2*4 E2*4 B2*4 D3*4 A3*4 A2*4 E3*4 E2*4 B2*4` |
| 4 | bass | `E2*16` |
| 5 | pad | `.*16` |
| 5 | pad | `.*64` |
| 5 | pad | `E3+G3+B3*8 E3+G3+B3*8 A3+C#4+E4*8 E3+G3+B3*8 E3+G3+B3*8 D3+F#3+A3*8 A3+C#4+E4*8 E3+G3+B3*8` |
| 5 | pad | `G3+B3+D4*8 D3+F#3+A3*8 B3+D4+F#4*8 A3+C#4+E4*8` |
| 5 | pad | `E3+G3+B3*8 E3+G3+B3*8 A3+C#4+E4*8 E3+G3+B3*8 E3+G3+B3*8 D3+F#3+A3*8 A3+C#4+E4*8 E3+G3+B3*8` |
| 5 | pad | `E3+G3+B3*16` |
| 6 | drum | `E2 .*7 E2 .*5 E2 .` |
| 6 | drum | `E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 .` |
| 6 | drum | `E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 .` |
| 6 | drum | `E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 .` |
| 6 | drum | `E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 . E2 .*7 E2 .*5 E2 .` |
| 6 | drum | `E2 .*7 E2 .*7` |
| 7 | tabor | `.*4 B3 .*3 .*4 B3 .*3` |
| 7 | tabor | `.*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3` |
| 7 | tabor | `.*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3` |
| 7 | tabor | `.*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3` |
| 7 | tabor | `.*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3 .*4 B3 .*3` |
| 7 | tabor | `.*4 B3 .*3 .*8` |

### ale_kettle_jig

A jig in 6/8 for the dining hall: the fiddle alone the first time through, the flute a third below it the second, and the harp rolling under the last part.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | fiddle | `.*12` |
| 1 | fiddle | `F#5 E5 D5 A4*2 D5 G5 F#5 E5 D5*2 B4 A4*2 D5 F#5 E5 D5 E5*2 C#5 A4*3 F#5 E5 D5 A4*2 D5 B5 A5 G5 F#5 E5 D5 E5 F#5 G5 A5 G5 E5 D5*3 A4 B4 C#5` |
| 1 | fiddle | `F#5 E5 D5 A4*2 D5 G5 F#5 E5 D5*2 B4 A4*2 D5 F#5 E5 D5 E5*2 C#5 A4*3 F#5 E5 D5 A4*2 D5 B5 A5 G5 F#5 E5 D5 E5 F#5 G5 A5 G5 E5 D5*3 . A4 C#5` |
| 1 | fiddle | `B5*2 F#5 D5*2 F#5 G5*2 B5 D6*2 B5 A5*2 F#5 D5 E5 F#5 E5 C#5 A4 A5*2 G5 F#5 D5 B4 B5*2 A5 G5 E5 B4 E5 F#5 G5 A5*2 G5 E5 C#5 A4 D5*3 C#5 B4 C#5` |
| 1 | fiddle | `B5*2 F#5 D5*2 F#5 G5*2 B5 D6*2 B5 A5*2 F#5 D5 E5 F#5 E5 C#5 A4 A5*2 G5 F#5 D5 B4 B5*2 A5 G5 E5 B4 E5 F#5 G5 A5*2 G5 E5 C#5 A4 D5*3 A4 B4 C#5` |
| 1 | fiddle | `F#5 E5 D5 A4*2 D5 G5 F#5 E5 D5*2 B4 A4*2 D5 F#5 E5 D5 E5*2 C#5 A4*3 F#5 E5 D5 A4*2 D5 B5 A5 G5 F#5 E5 D5 E5 F#5 G5 A5 G5 E5 D5*3 A4 B4 C#5` |
| 1 | fiddle | `F#5 E5 D5 A4*2 D5 G5 F#5 E5 D5*2 B4 A4*2 D5 F#5 E5 D5 E5*2 C#5 A4*3 F#5 E5 D5 A4*2 D5 B5 A5 G5 F#5 E5 D5 E5 F#5 G5 A5 G5 E5 D5*3 . A4 C#5` |
| 1 | fiddle | `B5*2 F#5 D5*2 F#5 G5*2 B5 D6*2 B5 A5*2 F#5 D5 E5 F#5 E5 C#5 A4 A5*2 G5 F#5 D5 B4 B5*2 A5 G5 E5 B4 E5 F#5 G5 A5*2 G5 E5 C#5 A4 D5*3 C#5 B4 C#5` |
| 1 | fiddle | `B5*2 F#5 D5*2 F#5 G5*2 B5 D6*2 B5 A5*2 F#5 D5 E5 F#5 E5 C#5 A4 A5*2 G5 F#5 D5 B4 B5*2 A5 G5 E5 B4 E5 F#5 G5 A5*2 G5 E5 C#5 A4 D5*3 .*3` |
| 1 | fiddle | `D5*6` |
| 2 | flute | `.*12` |
| 2 | flute | `.*48` |
| 2 | flute | `.*48` |
| 2 | flute | `.*48` |
| 2 | flute | `.*48` |
| 2 | flute | `D5 C#4 B4 F#4*2 B4 E5 D5 C#4 B4*2 G4 F#4*2 B4 D5 C#4 B4 C#4*2 A4 F#4*3 D5 C#4 B4 F#4*2 B4 G5 F#5 E5 D5 C#4 B4 C#4 D5 E5 F#5 E5 C#4 B4*3 F#4 G4 A4` |
| 2 | flute | `D5 C#4 B4 F#4*2 B4 E5 D5 C#4 B4*2 G4 F#4*2 B4 D5 C#4 B4 C#4*2 A4 F#4*3 D5 C#4 B4 F#4*2 B4 G5 F#5 E5 D5 C#4 B4 C#4 D5 E5 F#5 E5 C#4 B4*3 . F#4 A4` |
| 2 | flute | `G5*2 D5 B4*2 D5 E5*2 G5 B5*2 G5 F#5*2 D5 B4 C#4 D5 C#4 A4 F#4 F#5*2 E5 D5 B4 G4 G5*2 F#5 E5 C#4 G4 C#4 D5 E5 F#5*2 E5 C#4 A4 F#4 B4*3 A4 G4 A4` |
| 2 | flute | `G5*2 D5 B4*2 D5 E5*2 G5 B5*2 G5 F#5*2 D5 B4 C#4 D5 C#4 A4 F#4 F#5*2 E5 D5 B4 G4 G5*2 F#5 E5 C#4 G4 C#4 D5 E5 F#5*2 E5 C#4 A4 F#4 B4*3 .*3` |
| 2 | flute | `F#4*6` |
| 3 | lyre | `. D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2` |
| 3 | lyre | `. D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. B3+D4+F#4*2 . B3+D4+F#4*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . B3+D4+F#4*2 . B3+D4+F#4*2 . E3+G3+B3*2 . E3+G3+B3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. B3+D4+F#4*2 . B3+D4+F#4*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . B3+D4+F#4*2 . B3+D4+F#4*2 . E3+G3+B3*2 . E3+G3+B3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . G3+B3+D4*2 . G3+B3+D4*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. B3+D4+F#4*2 . B3+D4+F#4*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . B3+D4+F#4*2 . B3+D4+F#4*2 . E3+G3+B3*2 . E3+G3+B3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `. B3+D4+F#4*2 . B3+D4+F#4*2 . G3+B3+D4*2 . G3+B3+D4*2 . D3+F#3+A3*2 . D3+F#3+A3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . B3+D4+F#4*2 . B3+D4+F#4*2 . E3+G3+B3*2 . E3+G3+B3*2 . A3+C#4+E4*2 . A3+C#4+E4*2 . D3+F#3+A3*2 . D3+F#3+A3*2` |
| 3 | lyre | `D3+A3+D4+F#4*6` |
| 4 | bass | `D2*3 A2*3 A2*3 E3*3` |
| 4 | bass | `D2*3 A2*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 D2*3 A2*3 G2*3 D3*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `D2*3 A2*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 D2*3 A2*3 G2*3 D3*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `B2*3 F#3*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 B2*3 F#3*3 E2*3 B2*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `B2*3 F#3*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 B2*3 F#3*3 E2*3 B2*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `D2*3 A2*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 D2*3 A2*3 G2*3 D3*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `D2*3 A2*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 D2*3 A2*3 G2*3 D3*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `B2*3 F#3*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 B2*3 F#3*3 E2*3 B2*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `B2*3 F#3*3 G2*3 D3*3 D2*3 A2*3 A2*3 E3*3 B2*3 F#3*3 E2*3 B2*3 A2*3 E3*3 D2*3 A2*3` |
| 4 | bass | `D2*6` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 . A3 A3 A3 A3` |
| 5 | tabor | `A3 .*5` |
| 6 | drum | `D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5 D2 .*5` |
| 6 | drum | `D2 .*5` |
| 7 | harp | `.*12` |
| 7 | harp | `.*48` |
| 7 | harp | `.*48` |
| 7 | harp | `.*48` |
| 7 | harp | `.*48` |
| 7 | harp | `.*48` |
| 7 | harp | `.*48` |
| 7 | harp | `.*48` |
| 7 | harp | `B3 F#4 B4 D5 B4 F#4 G3 D4 G4 B4 G4 D4 D3 A3 D4 F#4 D4 A3 A3 E4 A4 C#5 A4 E4 B3 F#4 B4 D5 B4 F#4 E3 B3 E4 G4 E4 B3 A3 E4 A4 C#5 A4 E4 D3 A3 D4 F#4 D4 A3` |
| 7 | harp | `D3 A3 D4 F#4 A4 D5` |

### glowmoss

A slow cavern piece in F lydian: the bell over a rolling lyre, the G chord over an F in the bass for the raised fourth, then the flute.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | bell | `.*32` |
| 1 | bell | `C5*4 A4*2 B4*2 D5*6 B4*2 C5*4 E5*4 B4*8 A4*2 C5*2 F5*4 E5*2 D5*2 B4*4 A4*2 D5*2 F5*2 E5*2 C5*8` |
| 1 | bell | `.*8 .*8 F5*8 .*8 E5*8 .*8 C6*8 B5*8` |
| 1 | bell | `C5*4 A4*2 B4*2 D5*6 B4*2 C5*4 E5*4 B4*8 A4*2 C5*2 F5*4 E5*2 D5*2 B4*4 E5*4 G5*4 F5*8` |
| 1 | bell | `C6*8 B5*8 A5*8 F5*8` |
| 2 | flute | `.*32` |
| 2 | flute | `.*64` |
| 2 | flute | `F4*3 E4 D4*2 F4*2 G4*3 A4 B4*4 C5*2 A4*2 F4*2 A4*2 B4*2 D5*2 G5*4 E5*3 D5 C5*2 B4*2 B4*3 A4 G4*2 E4*2 F4*2 A4*2 C5*2 E5*2 D5*4 B4*4` |
| 2 | flute | `A4*8 B4*8 A4*8 G4*8 A4*8 B4*8 G4*8 A4*8` |
| 2 | flute | `.*8 .*8 C5*8 A4*8` |
| 3 | lyre | `F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2 F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2` |
| 3 | lyre | `F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2 A2*2 E3*2 A3*2 C4*2 E3*2 B3*2 E4*2 G4*2 F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2 D3*2 A3*2 D4*2 F4*2 C3*2 G3*2 C4*2 E4*2` |
| 3 | lyre | `F4*2 D4*2 A3*2 D3*2 G4*2 E4*2 B3*2 E3*2 A4*2 F4*2 C4*2 F3*2 B4*2 G4*2 D4*2 G3*2 C4*2 A3*2 E3*2 A2*2 G4*2 E4*2 B3*2 E3*2 A4*2 F4*2 C4*2 F3*2 B4*2 G4*2 D4*2 G3*2` |
| 3 | lyre | `F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2 A2*2 E3*2 A3*2 C4*2 E3*2 B3*2 E4*2 G4*2 F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2 C3*2 G3*2 C4*2 E4*2 F3*2 C4*2 F4*2 A4*2` |
| 3 | lyre | `F3*2 C4*2 F4*2 A4*2 F3*2 B3*2 D4*2 G4*2 F3*2 C4*2 F4*2 A4*2 F3 C4 F4 A4 C5*4` |
| 4 | pad | `F3+A3+C4*8 F2+G3+B3+D4*8 F3+A3+C4*8 F2+G3+B3+D4*8` |
| 4 | pad | `F3+A3+C4*8 F2+G3+B3+D4*8 A3+C4+E4*8 E3+G3+B3*8 F3+A3+C4*8 F2+G3+B3+D4*8 D3+F3+A3*8 C3+E3+G3*8` |
| 4 | pad | `D3+F3+A3*8 E3+G3+B3*8 F3+A3+C4*8 G3+B3+D4*8 A3+C4+E4*8 E3+G3+B3*8 F3+A3+C4*8 G3+B3+D4*8` |
| 4 | pad | `F3+A3+C4*8 F2+G3+B3+D4*8 A3+C4+E4*8 E3+G3+B3*8 F3+A3+C4*8 F2+G3+B3+D4*8 C3+E3+G3*8 F3+A3+C4*8` |
| 4 | pad | `F3+A3+C4*8 F2+G3+B3+D4*8 F3+A3+C4*8 F3+A3+C4*8` |
| 5 | drone | `F2+C3*8 F2+F3*8 F2+C3*8 F2+F3*8` |
| 5 | drone | `F2+C3*8 F2+F3*8 A2+E3*8 E2+B2*8 F2+C3*8 F2+F3*8 D2+A2*8 C2+G2*8` |
| 5 | drone | `D2+A2*8 E2+B2*8 F2+C3*8 G2+D3*8 A2+E3*8 E2+B2*8 F2+C3*8 G2+D3*8` |
| 5 | drone | `F2+C3*8 F2+F3*8 A2+E3*8 E2+B2*8 F2+C3*8 F2+F3*8 C2+G2*8 F2+C3*8` |
| 5 | drone | `F2+C3*8 F2+F3*8 F2+C3*8 F2+C3*8` |

### lamps_of_home

A gentle waltz for the evening: the flute sings it over the lyre, then over the harp, and the deep viol takes the middle part the second time with the flute above it.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `.*12` |
| 1 | flute | `F4*2 Bb4*2 D5*2 Eb5*3 D5 C5*2 C5*4 A4*2 Bb4*6 D5*2 G5*2 F5*2 Eb5*2 D5*2 C5*2 D5*3 C5 A4*2 C5*6` |
| 1 | flute | `F4*2 Bb4*2 D5*2 Eb5*3 D5 C5*2 C5*4 A4*2 Bb4*6 D5*2 G5*2 F5*2 Eb5*2 D5*2 C5*2 C5*2 Eb5*2 A4*2 Bb4*6` |
| 1 | flute | `G5*3 F5 Eb5*2 D5*4 F5*2 Eb5*3 D5 C5*2 Bb4*4 D5*2 C5*2 Eb5*2 G5*2 F5*4 D5*2 Eb5*2 D5*2 C5*2 C5*2 D5*2 Eb5*2` |
| 1 | flute | `F4*2 Bb4*2 D5*2 Eb5*3 D5 C5*2 C5*4 A4*2 Bb4*6 D5*2 G5*2 F5*2 Eb5*2 D5*2 C5*2 C5*2 Eb5*2 A4*2 Bb4*6` |
| 1 | flute | `Bb5*6 F5*6 G5*6 D5*6 G5*6 A5*6 G5*6 A5*6` |
| 1 | flute | `F4*2 Bb4*2 D5*2 Eb5*3 D5 C5*2 C5*4 A4*2 Bb4*6 D5*2 G5*2 F5*2 Eb5*2 D5*2 C5*2 C5*2 Eb5*2 A4*2 Bb4*6` |
| 1 | flute | `D5*6 Bb4*6` |
| 2 | viol | `.*12` |
| 2 | viol | `.*48` |
| 2 | viol | `.*48` |
| 2 | viol | `.*48` |
| 2 | viol | `.*48` |
| 2 | viol | `G4*3 F4 Eb4*2 D4*4 F4*2 Eb4*3 D4 C4*2 Bb3*4 D4*2 C4*2 Eb4*2 G4*2 F4*4 D4*2 Eb4*2 D4*2 C4*2 C4*2 D4*2 Eb4*2` |
| 2 | viol | `.*48` |
| 2 | viol | `.*12` |
| 3 | lyre | `.*12` |
| 3 | lyre | `.*2 Bb3+D4+F4*2 Bb3+D4+F4*2 .*2 Eb4+G4+Bb4*2 Eb4+G4+Bb4*2 .*2 F4+A4+C5*2 F4+A4+C5*2 .*2 Bb3+D4+F4*2 Bb3+D4+F4*2 .*2 G3+Bb3+D4*2 G3+Bb3+D4*2 .*2 C4+Eb4+G4*2 C4+Eb4+G4*2 .*2 F4+A4+C5*2 F4+A4+C5*2 .*2 F4+A4+C5*2 F4+A4+C5*2` |
| 3 | lyre | `.*48` |
| 3 | lyre | `.*2 Eb4+G4+Bb4*2 Eb4+G4+Bb4*2 .*2 Bb3+D4+F4*2 Bb3+D4+F4*2 .*2 C4+Eb4+G4*2 C4+Eb4+G4*2 .*2 G3+Bb3+D4*2 G3+Bb3+D4*2 .*2 Eb4+G4+Bb4*2 Eb4+G4+Bb4*2 .*2 D4+F4+A4*2 D4+F4+A4*2 .*2 C4+Eb4+G4*2 C4+Eb4+G4*2 .*2 F4+A4+C5*2 F4+A4+C5*2` |
| 3 | lyre | `.*48` |
| 3 | lyre | `.*2 Eb4+G4+Bb4*2 Eb4+G4+Bb4*2 .*2 Bb3+D4+F4*2 Bb3+D4+F4*2 .*2 C4+Eb4+G4*2 C4+Eb4+G4*2 .*2 G3+Bb3+D4*2 G3+Bb3+D4*2 .*2 Eb4+G4+Bb4*2 Eb4+G4+Bb4*2 .*2 D4+F4+A4*2 D4+F4+A4*2 .*2 C4+Eb4+G4*2 C4+Eb4+G4*2 .*2 F4+A4+C5*2 F4+A4+C5*2` |
| 3 | lyre | `.*2 Bb3+D4+F4*2 Bb3+D4+F4*2 .*2 Eb4+G4+Bb4*2 Eb4+G4+Bb4*2 .*2 F4+A4+C5*2 F4+A4+C5*2 .*2 Bb3+D4+F4*2 Bb3+D4+F4*2 .*2 G3+Bb3+D4*2 G3+Bb3+D4*2 .*2 C4+Eb4+G4*2 C4+Eb4+G4*2 .*2 F4+A4+C5*2 F4+A4+C5*2 .*2 Bb3+D4+F4*2 Bb3+D4+F4*2` |
| 3 | lyre | `.*12` |
| 4 | harp | `Bb2 F3 Bb3 D4 Bb3 F3 F3 C4 F4 A4 F4 C4` |
| 4 | harp | `.*48` |
| 4 | harp | `Bb2 F3 Bb3 D4 Bb3 F3 Eb3 Bb3 Eb4 G4 Eb4 Bb3 F3 C4 F4 A4 F4 C4 Bb2 F3 Bb3 D4 Bb3 F3 G3 D4 G4 Bb4 G4 D4 C3 G3 C4 Eb4 C4 G3 F3 C4 F4 A4 F4 C4 Bb2 F3 Bb3 D4 Bb3 F3` |
| 4 | harp | `.*48` |
| 4 | harp | `Bb2 F3 Bb3 D4 Bb3 F3 Eb3 Bb3 Eb4 G4 Eb4 Bb3 F3 C4 F4 A4 F4 C4 Bb2 F3 Bb3 D4 Bb3 F3 G3 D4 G4 Bb4 G4 D4 C3 G3 C4 Eb4 C4 G3 F3 C4 F4 A4 F4 C4 Bb2 F3 Bb3 D4 Bb3 F3` |
| 4 | harp | `.*48` |
| 4 | harp | `.*48` |
| 4 | harp | `Bb2 F3 Bb3 D4 F4 Bb4 D5*6` |
| 5 | bass | `Bb2*2 .*2 F3*2 F2*2 .*2 C3*2` |
| 5 | bass | `Bb2*2 .*2 F3*2 Eb2*2 .*2 Bb2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2 G2*2 .*2 D3*2 C2*2 .*2 G2*2 F2*2 .*2 C3*2 F2*2 .*2 C3*2` |
| 5 | bass | `Bb2*2 .*2 F3*2 Eb2*2 .*2 Bb2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2 G2*2 .*2 D3*2 C2*2 .*2 G2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2` |
| 5 | bass | `Eb2*2 .*2 Bb2*2 Bb2*2 .*2 F3*2 C2*2 .*2 G2*2 G2*2 .*2 D3*2 Eb2*2 .*2 Bb2*2 D2*2 .*2 A2*2 C2*2 .*2 G2*2 F2*2 .*2 C3*2` |
| 5 | bass | `Bb2*2 .*2 F3*2 Eb2*2 .*2 Bb2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2 G2*2 .*2 D3*2 C2*2 .*2 G2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2` |
| 5 | bass | `Eb2*2 .*2 Bb2*2 Bb2*2 .*2 F3*2 C2*2 .*2 G2*2 G2*2 .*2 D3*2 Eb2*2 .*2 Bb2*2 D2*2 .*2 A2*2 C2*2 .*2 G2*2 F2*2 .*2 C3*2` |
| 5 | bass | `Bb2*2 .*2 F3*2 Eb2*2 .*2 Bb2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2 G2*2 .*2 D3*2 C2*2 .*2 G2*2 F2*2 .*2 C3*2 Bb2*2 .*2 F3*2` |
| 5 | bass | `Bb2*6 Bb2*6` |
| 6 | pad | `.*12` |
| 6 | pad | `.*48` |
| 6 | pad | `.*48` |
| 6 | pad | `Eb3+G3+Bb3*6 Bb3+D4+F4*6 C3+Eb3+G3*6 G3+Bb3+D4*6 Eb3+G3+Bb3*6 D3+F3+A3*6 C3+Eb3+G3*6 F3+A3+C4*6` |
| 6 | pad | `.*48` |
| 6 | pad | `Eb3+G3+Bb3*6 Bb3+D4+F4*6 C3+Eb3+G3*6 G3+Bb3+D4*6 Eb3+G3+Bb3*6 D3+F3+A3*6 C3+Eb3+G3*6 F3+A3+C4*6` |
| 6 | pad | `Bb3+D4+F4*6 Eb3+G3+Bb3*6 F3+A3+C4*6 Bb3+D4+F4*6 G3+Bb3+D4*6 C3+Eb3+G3*6 F3+A3+C4*6 Bb3+D4+F4*6` |
| 6 | pad | `Bb2+F3+Bb3+D4*12` |

### drums_at_the_gate

A siege at the gate, in C minor with the raised seventh: drums first, then the viol's ostinato, the horn's defiant tune, and a climb that stops on the dominant, so the piece comes round again unresolved.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | drum | `C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 C2 C2 C2` |
| 1 | drum | `C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 C2 C2 C2 C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 C2 C2 C2` |
| 1 | drum | `C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3 C2 .*3` |
| 1 | drum | `C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 C2 C2 C2 C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 . C2 . C2 . . C2 C2 C2 C2 C2` |
| 1 | drum | `C2 . C2 . C2 . C2 . C2 . C2 . C2 . C2 . C2 . C2 . C2 C2 C2 C2 C2 C2 C2 C2 C2 C2 C2 C2` |
| 2 | tabor | `.*8 .*8 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3` |
| 2 | tabor | `. G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3` |
| 2 | tabor | `.*64` |
| 2 | tabor | `. G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3` |
| 2 | tabor | `. G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3 . G3` |
| 3 | viol | `.*8 .*8 C3 C3 G3 C3 Eb3 C3 G3 C3 C3 C3 G3 C3 Eb3 C3 G3 C3` |
| 3 | viol | `C3 C3 G3 C3 Eb3 C3 G3 C3 C3 C3 G3 C3 Eb3 C3 G3 C3 Ab2 Ab2 Eb3 Ab2 C3 Ab2 Eb3 Ab2 G2 G2 D3 G2 B2 G2 D3 G2 C3 C3 G3 C3 Eb3 C3 G3 C3 C3 C3 G3 C3 Eb3 C3 G3 C3 F2 F2 C3 F2 Ab2 F2 C3 F2 G2 G2 D3 G2 B2 G2 D3 G2` |
| 3 | viol | `Ab2 Ab2 Eb3 Ab2 C3 Ab2 Eb3 Ab2 F2 F2 C3 F2 Ab2 F2 C3 F2 C3 C3 G3 C3 Eb3 C3 G3 C3 G2 G2 D3 G2 B2 G2 D3 G2 Ab2 Ab2 Eb3 Ab2 C3 Ab2 Eb3 Ab2 F2 F2 C3 F2 Ab2 F2 C3 F2 G2 G2 D3 G2 B2 G2 D3 G2 G2 G2 D3 G2 B2 G2 D3 G2` |
| 3 | viol | `C3 C3 G3 C3 Eb3 C3 G3 C3 C3 C3 G3 C3 Eb3 C3 G3 C3 Ab2 Ab2 Eb3 Ab2 C3 Ab2 Eb3 Ab2 G2 G2 D3 G2 B2 G2 D3 G2 C3 C3 G3 C3 Eb3 C3 G3 C3 C3 C3 G3 C3 Eb3 C3 G3 C3 F2 F2 C3 F2 Ab2 F2 C3 F2 G2 G2 D3 G2 B2 G2 D3 G2` |
| 3 | viol | `Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 Ab2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2` |
| 4 | bass | `.*32` |
| 4 | bass | `C2*3 C2*3 C2*2 C2*3 C2*3 C2*2 Ab2*3 Ab2*3 Ab2*2 G2*3 G2*3 G2*2 C2*3 C2*3 C2*2 C2*3 C2*3 C2*2 F2*3 F2*3 F2*2 G2*3 G2*3 G2*2` |
| 4 | bass | `Ab2*3 Ab2*3 Ab2*2 F2*3 F2*3 F2*2 C2*3 C2*3 C2*2 G2*3 G2*3 G2*2 Ab2*3 Ab2*3 Ab2*2 F2*3 F2*3 F2*2 G2*3 G2*3 G2*2 G2*3 G2*3 G2*2` |
| 4 | bass | `C2*3 C2*3 C2*2 C2*3 C2*3 C2*2 Ab2*3 Ab2*3 Ab2*2 G2*3 G2*3 G2*2 C2*3 C2*3 C2*2 C2*3 C2*3 C2*2 F2*3 F2*3 F2*2 G2*3 G2*3 G2*2` |
| 4 | bass | `Ab1*16 G1*16` |
| 5 | horn | `.*32` |
| 5 | horn | `.*64` |
| 5 | horn | `C4*3 Eb4 Ab4*4 G4*2 F4*2 C4*4 Eb4*3 D4 C4*2 G3*2 B3*4 D4*4 Eb4*3 F4 G4*2 Ab4*2 G4*2 F4*2 Eb4*2 D4*2 D4*3 Eb4 D4*2 B3*2 G3*8` |
| 5 | horn | `C3+G3*2 .*6 C3+G3*2 .*6 Ab3+Eb4*2 .*6 G3+D4*2 .*6 C3+G3*2 .*6 C3+G3*2 .*6 F3+C4*2 .*6 G3+D4*2 .*6` |
| 5 | horn | `Ab3+C4+Eb4*16 G3+B3+D4*16` |
| 6 | flute | `.*32` |
| 6 | flute | `.*64` |
| 6 | flute | `.*64` |
| 6 | flute | `G5*8 Eb5*8 C5*8 B4*8 G5*8 Ab5*8 F5*8 D5*8` |
| 6 | flute | `Eb5*8 F5*8 D5*8 B4*8` |
| 7 | bell | `.*32` |
| 7 | bell | `.*64` |
| 7 | bell | `C6*8 .*8 .*8 .*8 Ab5*8 .*8 .*8 .*8` |
| 7 | bell | `.*64` |
| 7 | bell | `C6*16 B5*16` |

### hold_the_breach

A fight in the halls, in 7/8 (two, two, three) and D phrygian: the fiddle's tune twice, the second time an octave up over the horn, then the horn's own tune with the bell tolling.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | fiddle | `.*28` |
| 1 | fiddle | `A4*2 Bb4*2 A4*3 G4*2 F4*2 Eb4*3 D4*2 F4*2 A4*3 G4*2 Bb4*2 C5*3 D5*2 C5*2 Bb4*3 C5*2 Bb4*2 G4*3 A4*2 G4 F4 Eb4*3 D4*7` |
| 1 | fiddle | `A5*2 Bb5*2 A5*3 G5*2 F5*2 Eb5*3 D5*2 F5*2 A5*3 G5*2 Bb5*2 C6*3 D5*2 C5*2 Bb4*3 C5*2 Bb4*2 G4*3 A4*2 G4 F4 Eb4*3 D4*7` |
| 1 | fiddle | `.*56` |
| 1 | fiddle | `A4*2 Bb4*2 A4*3 G4*2 F4*2 Eb4*3 D4*2 F4*2 A4*3 G4*2 Bb4*2 C5*3 D5*2 C5*2 Bb4*3 C5*2 Bb4*2 G4*3 A4*2 G4 F4 Eb4*3 D4*7` |
| 1 | fiddle | `A4*2 Bb4*2 A4*3 Bb4*2 A4*2 G4*3 F4*2 Eb4*2 D4*3 D4*7` |
| 2 | horn | `.*28` |
| 2 | horn | `.*56` |
| 2 | horn | `D3+A3*7 Eb3+Bb3*7 D3+A3*7 C3+G3*7 D3+A3*7 Eb3+Bb3*7 D3+A3*7 D3+A3*7` |
| 2 | horn | `F3*2 Bb3*2 D4*3 Eb4*2 D4*2 C4*3 D4*2 Bb3*2 G3*3 Bb3*2 G3*2 Eb3*3 F3*2 Bb3*2 D4*3 Eb4*2 G4*2 C4*3 Eb4*2 C4*2 A3*3 D4*7` |
| 2 | horn | `D3+A3*7 Eb3+Bb3*7 D3+A3*7 C3+G3*7 D3+A3*7 Eb3+Bb3*7 D3+A3*7 D3+A3*7` |
| 2 | horn | `D3+A3*7 Eb3+G3*7 D3+A3*7 D3+A3*7` |
| 3 | bass | `.*7 .*7 D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3` |
| 3 | bass | `D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 C2*2 C2*2 G2*3 D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 D2*2 D2*2 A2*3` |
| 3 | bass | `D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 C2*2 C2*2 G2*3 D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 D2*2 D2*2 A2*3` |
| 3 | bass | `Bb2*2 Bb2*2 F3*3 C2*2 C2*2 G2*3 G2*2 G2*2 D3*3 Eb2*2 Eb2*2 Bb2*3 Bb2*2 Bb2*2 F3*3 C2*2 C2*2 G2*3 A2*2 A2*2 E3*3 D2*2 D2*2 A2*3` |
| 3 | bass | `D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 C2*2 C2*2 G2*3 D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 D2*2 D2*2 A2*3` |
| 3 | bass | `D2*2 D2*2 A2*3 Eb2*2 Eb2*2 Bb2*3 D2*2 D2*2 A2*3 D2*7` |
| 4 | drum | `D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2` |
| 4 | drum | `D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2 D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2` |
| 4 | drum | `D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2 D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2` |
| 4 | drum | `D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2 D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2` |
| 4 | drum | `D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2 D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 . . D2 . D2 . D2 D2 D2` |
| 4 | drum | `D2 . D2 . D2 . . D2 . D2 . D2 . . D2 D2 D2 D2 D2 D2 D2 D2 .*6` |
| 5 | tabor | `. A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3` |
| 5 | tabor | `. A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3` |
| 5 | tabor | `. A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3` |
| 5 | tabor | `.*56` |
| 5 | tabor | `. A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3` |
| 5 | tabor | `. A3 . A3 . A3 A3 . A3 . A3 . A3 A3 . A3 . A3 . A3 A3 .*7` |
| 6 | bell | `.*28` |
| 6 | bell | `.*56` |
| 6 | bell | `.*56` |
| 6 | bell | `D5*7 .*7 .*7 .*7 D5*7 .*7 .*7 A4*7` |
| 6 | bell | `.*56` |
| 6 | bell | `.*7 .*7 .*7 D5*7` |

### songs_under_stone

A second menu theme, a hymn in G aeolian: the flute's tune over the lyre and the choir, the horn's answer with the flute high above it (its last chord D major, to lead home), and the tune again over the horn.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `.*32` |
| 1 | flute | `D5*3 C5 Bb4*2 G4*2 Bb4*3 C5 D5*2 Eb5*2 F5*4 D5*4 C5*3 D5 C5*2 A4*2 G4*3 A4 Bb4*2 D5*2 Eb5*3 D5 C5*2 G5*2 G5*2 F5*2 Eb5*2 C5*2 D5*8` |
| 1 | flute | `G5*8 A5*8 F5*8 G5*8 Bb5*8 A5*8 G5*8 F#5*8` |
| 1 | flute | `D5*3 C5 Bb4*2 G4*2 Bb4*3 C5 D5*2 Eb5*2 F5*4 D5*4 C5*3 D5 C5*2 A4*2 G4*3 A4 Bb4*2 D5*2 Eb5*3 D5 C5*2 G5*2 G5*2 F5*2 Eb5*2 C5*2 G4*8` |
| 2 | horn | `.*32` |
| 2 | horn | `.*64` |
| 2 | horn | `G3*3 Bb3 Eb4*4 F4*3 Eb4 D4*2 C4*2 D4*3 F4 A4*4 G4*4 D4*4 Eb4*3 F4 G4*2 Bb4*2 A4*3 G4 F4*2 C4*2 Eb4*4 D4*2 C4*2 D4*8` |
| 2 | horn | `G3*8 G3*8 F3*8 F3*8 G3*8 G3*8 Bb3*4 A3*4 G3*8` |
| 3 | lyre | `G2 D3 G3 D3 Bb3 D3 G3 D3 Eb3 Bb3 Eb4 Bb3 G4 Bb3 Eb4 Bb3 Bb2 F3 Bb3 F3 D4 F3 Bb3 F3 F3 C4 F4 C4 A4 C4 F4 C4` |
| 3 | lyre | `G2 D3 G3 D3 Bb3 D3 G3 D3 Eb3 Bb3 Eb4 Bb3 G4 Bb3 Eb4 Bb3 Bb2 F3 Bb3 F3 D4 F3 Bb3 F3 F3 C4 F4 C4 A4 C4 F4 C4 G2 D3 G3 D3 Bb3 D3 G3 D3 C3 G3 C4 G3 Eb4 G3 C4 G3 Eb3 Bb3 Eb4 G4 F3 C4 F4 A4 G2 D3 G3 D3 Bb3 D3 G3 D3` |
| 3 | lyre | `Eb3 Bb3 Eb4 Bb3 G4 Bb3 Eb4 Bb3 F3 C4 F4 C4 A4 C4 F4 C4 D3 A3 D4 A3 F4 A3 D4 A3 G2 D3 G3 D3 Bb3 D3 G3 D3 Eb3 Bb3 Eb4 Bb3 G4 Bb3 Eb4 Bb3 F3 C4 F4 C4 A4 C4 F4 C4 C3 G3 C4 G3 Eb4 G3 C4 G3 D3 A3 D4 A3 Gb4 A3 D4 A3` |
| 3 | lyre | `G2 D3 G3 D3 Bb3 D3 G3 D3 Eb3 Bb3 Eb4 Bb3 G4 Bb3 Eb4 Bb3 Bb2 F3 Bb3 F3 D4 F3 Bb3 F3 F3 C4 F4 C4 A4 C4 F4 C4 G2 D3 G3 D3 Bb3 D3 G3 D3 C3 G3 C4 G3 Eb4 G3 C4 G3 Eb3 Bb3 Eb4 G4 F3 C4 F4 A4 G2 D3 G3 D3 Bb3 D3 G3 D3` |
| 4 | pad | `.*8 .*8 Bb3+D4+F4*8 F3+A3+C4*8` |
| 4 | pad | `G3+Bb3+D4*8 Eb3+G3+Bb3*8 Bb3+D4+F4*8 F3+A3+C4*8 G3+Bb3+D4*8 C3+Eb3+G3*8 Eb3+G3+Bb3*4 F3+A3+C4*4 G3+Bb3+D4*8` |
| 4 | pad | `Eb3+G3+Bb3*8 F3+A3+C4*8 D3+F3+A3*8 G3+Bb3+D4*8 Eb3+G3+Bb3*8 F3+A3+C4*8 C3+Eb3+G3*8 D3+Gb3+A3*8` |
| 4 | pad | `G3+Bb3+D4*8 Eb3+G3+Bb3*8 Bb3+D4+F4*8 F3+A3+C4*8 G3+Bb3+D4*8 C3+Eb3+G3*8 Eb3+G3+Bb3*4 F3+A3+C4*4 G3+Bb3+D4*8` |
| 5 | bass | `.*32` |
| 5 | bass | `G2*4 D3*4 Eb2*4 Bb2*4 Bb2*4 F3*4 F2*4 C3*4 G2*4 D3*4 C2*4 G2*4 Eb2*4 F2*4 G2*4 D3*4` |
| 5 | bass | `Eb2*4 Bb2*4 F2*4 C3*4 D2*4 A2*4 G2*4 D3*4 Eb2*4 Bb2*4 F2*4 C3*4 C2*4 G2*4 D2*4 A2*4` |
| 5 | bass | `G2*4 D3*4 Eb2*4 Bb2*4 Bb2*4 F3*4 F2*4 C3*4 G2*4 D3*4 C2*4 G2*4 Eb2*4 F2*4 G2*4 D3*4` |
| 6 | bell | `G5*8 .*8 .*8 .*8` |
| 6 | bell | `D6*8 .*8 .*8 .*8 .*8 .*8 .*8 .*8` |
| 6 | bell | `Eb6*8 .*8 .*8 .*8 .*8 .*8 .*8 .*8` |
| 6 | bell | `G6*8 .*8 .*8 .*8 .*8 .*8 .*8 G5+D6*8` |
| 7 | drum | `.*32` |
| 7 | drum | `.*64` |
| 7 | drum | `G2 .*7 .*8 .*8 .*8 G2 .*7 .*8 .*8 D2 . D2 . D2 D2 D2 D2` |
| 7 | drum | `G2 .*7 .*8 .*8 .*8 G2 .*7 .*8 .*8 G2 .*7` |

### the_empty_seat

A lament in D minor, after a death: the deep viol sings it over the lyre with a bell tolling, the flute takes the second part over the viol, and it ends on D major, a light left on.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | viol | `A3*4 D4*3 E4 F4*4 D4*2 Bb3*2 G3*3 A3 Bb3*2 D4*2 E4*4 C#4*4 D4*3 E4 F4*2 A4*2 G4*3 F4 E4*2 C4*2 D4*4 C#4*4 D4*8` |
| 1 | viol | `F3*4 A3*4 G3*4 E3*4 F3*4 D3*4 D3*4 F3*4 G3*4 Bb3*4 A3*4 F3*4 F3*4 D3*4 E3*4 C#3*4` |
| 1 | viol | `F4*8 D4*8 E4*4 C#4*4 D4*8` |
| 2 | flute | `.*64` |
| 2 | flute | `A4*3 C5 F5*4 E5*3 D5 C5*2 G4*2 A4*3 Bb4 A4*2 F4*2 D5*4 Bb4*4 Bb4*3 A4 G4*2 D5*2 F5*4 E5*2 D5*2 D5*2 C5*2 Bb4*2 G4*2 A4*8` |
| 2 | flute | `A4*8 Bb4*8 A4*8 F#4*8` |
| 3 | lyre | `D3*2 A3*2 D4*2 F4*2 Bb2*2 F3*2 Bb3*2 D4*2 G3*2 D4*2 G4*2 Bb4*2 A2*2 E3*2 A3*2 Db4*2 D3*2 A3*2 D4*2 F4*2 F3*2 C4*2 F4*2 A4*2 G3*2 Bb4*2 A2*2 Db4*2 D3*2 A3*2 D4*2 F4*2` |
| 3 | lyre | `F3*2 C4*2 F4*2 A4*2 C3*2 G3*2 C4*2 E4*2 D3*2 A3*2 D4*2 F4*2 Bb2*2 F3*2 Bb3*2 D4*2 G3*2 D4*2 G4*2 Bb4*2 D3*2 A3*2 D4*2 F4*2 Bb2*2 F3*2 Bb3*2 D4*2 A2*2 E3*2 A3*2 Db4*2` |
| 3 | lyre | `D3*2 A3*2 D4*2 F4*2 G3*2 D4*2 G4*2 Bb4*2 A2*2 E3*2 A3*2 Db4*2 D3 A3 D4 F#4 A4*4` |
| 4 | bass | `D2*8 Bb2*8 G2*8 A2*8 D2*8 F2*8 G2*4 A2*4 D2*8` |
| 4 | bass | `F2*8 C2*8 D2*8 Bb2*8 G2*8 D2*8 Bb2*8 A2*8` |
| 4 | bass | `D2*8 G2*8 A2*8 D2*8` |
| 5 | pad | `.*64` |
| 5 | pad | `F3+A3+C4*8 C3+E3+G3*8 D3+F3+A3*8 Bb3+D4+F4*8 G3+Bb3+D4*8 D3+F3+A3*8 Bb3+D4+F4*8 A3+Db4+E4*8` |
| 5 | pad | `D3+F3+A3*8 G3+Bb3+D4*8 A3+Db4+E4*8 D3+Gb3+A3*8` |
| 6 | bell | `D4*8 .*8 .*8 .*8 D4*8 .*8 .*8 .*8` |
| 6 | bell | `.*64` |
| 6 | bell | `D4*8 .*8 .*8 .*8` |

### the_gate_holds

A short fanfare in C major when a siege is beaten: the horn's call, the flute running up and down over it, and the whole hall on the last chord.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | horn | `G3*3 G3 C4*2 E4*2 G4*4 E4*2 C4*2 F4*3 E4 D4*2 C4*2 B3*2 D4*2 G4*4 C4+E4+G4*16` |
| 2 | flute | `.*8 .*4 G5 A5 B5 C6 A5*2 C6*2 F6*2 C6*2 D6 C6 B5 A5 G5 A5 B5 D6 E6*8 .*8` |
| 3 | bass | `C2*3 C2 G2*4 C2*3 C2 G2*4 F2*3 F2 C3*4 G2*3 G2 D3*4 C2*16` |
| 4 | drum | `C2 .*2 C2 C2 .*3 C2 .*2 C2 C2 .*3 C2 . C2 . C2 . C2 . C2 C2 C2 C2 C2 C2 C2 C2 C2 .*7 .*8` |
| 5 | pad | `.*8 .*8 F3+A3+C4*8 G3+B3+D4*8 C3+E3+G3+C4*16` |
| 6 | harp | `.*8 .*8 .*8 .*8 C4 E4 G4 C5 E5 G5 C6*2 .*8` |
| 7 | bell | `.*8 .*8 .*8 .*8 C5+G5+C6*16` |

### the_quiet_shift

An easy working tune in A major pentatonic for the calm hours: the harp sings over the lyre's rolling chords, the hand drum keeps an unhurried step from the second part, and the bell marks the end of each part.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | harp | `E5*2 C#5*2 B4*2 A4*2 F#4*3 A4 B4*2 C#5*2 A4*2 B4*2 C#5*2 E5*2 B4*6 .*2` |
| 1 | harp | `E5*2 F#5*2 E5*2 C#5*2 B4*3 C#5 A4*2 F#4*2 A4*2 F#4*2 E4*2 F#4*2 A4*8` |
| 1 | harp | `C#6*3 B5 A5*2 F#5*2 A5*4 E5*4 F#5*2 E5*2 C#5*2 B4*2 C#5*2 E5*2 B4*4` |
| 1 | harp | `A4*2 C#5*2 E5*2 F#5*2 E5*3 C#5 B4*2 A4*2 B4*2 C#5*2 B4*2 E4*2 A4*8` |
| 2 | lyre | `A2 E3 A3 C#4 E4 C#4 A3 E3 F#2 C#3 F#3 A3 C#4 A3 F#3 C#3 D3 A3 D4 F#4 A4 F#4 D4 A3 E2 B2 E3 G#3 B3 G#3 E3 B2` |
| 2 | lyre | `A2 E3 A3 C#4 E4 C#4 A3 E3 F#2 C#3 F#3 A3 C#4 A3 F#3 C#3 D3 A3 D4 F#4 A4 F#4 D4 A3 A2 E3 A3 C#4 E4 C#4 A3 E3` |
| 2 | lyre | `F#2 C#3 F#3 A3 C#4 A3 F#3 C#3 A2 E3 A3 C#4 E4 C#4 A3 E3 D3 A3 D4 F#4 A4 F#4 D4 A3 E2 B2 E3 G#3 B3 G#3 E3 B2` |
| 2 | lyre | `A2 E3 A3 C#4 E4 C#4 A3 E3 F#2 C#3 F#3 A3 C#4 A3 F#3 C#3 E2 B2 E3 G#3 B3 G#3 E3 B2 A2 E3 A3 C#4 E4 C#4 A3 E3` |
| 3 | bass | `A2*4 E2*4 F#2*4 C#3*4 D2*4 A2*4 E2*4 B2*4` |
| 3 | bass | `A2*4 E2*4 F#2*4 C#3*4 D2*4 A2*4 A2*4 E2*4` |
| 3 | bass | `F#2*4 C#3*4 A2*4 E2*4 D2*4 A2*4 E2*4 B2*4` |
| 3 | bass | `A2*4 E2*4 F#2*4 C#3*4 E2*4 B2*4 A2*4 E2*4` |
| 4 | tabor | `.*32` |
| 4 | tabor | `.*4 A3 . A3 . .*4 A3 . A3 . .*4 A3 . A3 . .*4 A3 . A3 .` |
| 4 | tabor | `.*4 A3 . A3 . .*4 A3 . A3 . .*4 A3 . A3 . .*4 A3 . A3 .` |
| 4 | tabor | `.*4 A3 . A3 . .*4 A3 . A3 . .*4 A3 . A3 . .*4 A3 . A3 .` |
| 5 | bell | `.*24 E6*8` |
| 5 | bell | `.*24 A5*8` |
| 5 | bell | `.*24 C#6*8` |
| 5 | bell | `.*24 A5+E6*8` |

### the_lightless_reach

For the view deep under the mountain, in B phrygian: the bellows drone and slow choir chords, bell drips falling into the dark, the deep viol feeling its way down to B, and two low harp chords like distant echoes.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | drone | `B1+F#2*64 B1+F#2*32` |
| 2 | pad | `B2+F#3+D4*16 C3+G3+E4*16 B2+F#3+D4*16 A2+E3+C4*16 G2+D3+B3*16 B2+F#3+D4*16` |
| 3 | bell | `.*6 F#6 .*9 .*12 D6 .*3 .*7 B5 .*8 .*16 .*3 C6 .*12 .*4 F#5 .*11` |
| 4 | viol | `.*16 F#3*6 G3*2 A3*4 G3*2 F#3*2 E3*8 D3*4 E3*4 F#3*8 B2*8 C3*4 D3*4 E3*6 D3*2 C3*4 B2*12` |
| 5 | harp | `.*48 B3 D4 F#4 .*13 .*16 B2 F#3 C4 .*13` |

### snow_on_the_crags

A winter tune in F# minor: the bone flute like wind over the crags, the harp's cold arpeggios, a still choir and single bell notes falling like snow.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | flute | `C#5*4 A4*2 F#4*2 A4*3 B4 A4*2 F#4*2 E4*2 A4*2 C#5*2 E5*2 B4*6 .*2` |
| 1 | flute | `C#5*3 D5 C#5*2 A4*2 B4*2 D5*2 F#5*4 F#5*2 E5*2 D5*2 A4*2 G#4*6 .*2` |
| 1 | flute | `A5*4 F#5*2 D5*2 E5*3 C#5 A4*4 B4*2 D5*2 F#5*2 E5 D5 C#5*8` |
| 1 | flute | `D5*2 F#5*2 A5*2 F#5*2 G#5*3 F#5 E5*2 B4*2 C#5*4 A4*2 F#4*2 F#4*8` |
| 2 | harp | `F#3 C#4 F#4 A4 C#5 A4 F#4 C#4 D3 A3 D4 F#4 A4 F#4 D4 A3 A2 E3 A3 C#4 E4 C#4 A3 E3 E3 B3 E4 G#4 B4 G#4 E4 B3` |
| 2 | harp | `F#3 C#4 F#4 A4 C#5 A4 F#4 C#4 B2 F#3 B3 D4 F#4 D4 B3 F#3 D3 A3 D4 F#4 A4 F#4 D4 A3 C#3 G#3 C#4 E4 G#4 E4 C#4 G#3` |
| 2 | harp | `D3 A3 D4 F#4 A4 F#4 D4 A3 A2 E3 A3 C#4 E4 C#4 A3 E3 B2 F#3 B3 D4 F#4 D4 B3 F#3 F#3 C#4 F#4 A4 C#5 A4 F#4 C#4` |
| 2 | harp | `D3 A3 D4 F#4 A4 F#4 D4 A3 E3 B3 E4 G#4 B4 G#4 E4 B3 F#3 C#4 F#4 A4 C#5 A4 F#4 C#4 F#3 C#4 F#4 A4 C#5 A4 F#4 C#4` |
| 3 | pad | `F#3+A3+C#4*8 D3+F#3+A3*8 A3+C#4+E4*8 E3+G#3+B3*8` |
| 3 | pad | `F#3+A3+C#4*8 B2+D3+F#3*8 D3+F#3+A3*8 C#3+E3+G#3*8` |
| 3 | pad | `D3+F#3+A3*8 A3+C#4+E4*8 B2+D3+F#3*8 F#3+A3+C#4*8` |
| 3 | pad | `D3+F#3+A3*8 E3+G#3+B3*8 F#3+A3+C#4*8 F#3+A3+C#4*8` |
| 4 | bass | `F#2*8 D2*8 A2*8 E2*8` |
| 4 | bass | `F#2*8 B2*8 D2*8 C#2*8` |
| 4 | bass | `D2*8 A2*8 B2*8 F#2*8` |
| 4 | bass | `D2*8 E2*8 F#2*8 F#2*8` |
| 5 | bell | `.*5 C#6 .*10 .*3 A6 .*12` |
| 5 | bell | `.*7 F#6 .*8 .*11 E6 .*4` |
| 5 | bell | `.*2 A5 .*13 .*9 C#6 .*6` |
| 5 | bell | `.*6 F#6 .*9 .*16` |

### first_thaw_reel

A reel in A mixolydian for the first day of spring: the fiddle alone the first time through over the drum and the low string, then the flute's long notes, the hand drum and the choir join it, and the bell rings out the end.

| Voice | Instrument | Notes |
|---|---|---|
| 1 | fiddle | `A4 C#5 E5 C#5 A5 E5 C#5 E5 G4 B4 D5 B4 G5 D5 B4 D5 A4 C#5 E5 F#5 G5 F#5 E5 C#5 D5 B4 G4 B4 A4*2 .*2` |
| 1 | fiddle | `A4 C#5 E5 C#5 A5 E5 C#5 E5 G4 B4 D5 B4 G5 D5 B4 D5 A4 C#5 E5 F#5 G5 F#5 E5 C#5 D5 B4 G4 B4 A4*2 .*2` |
| 1 | fiddle | `F#5 A5 F#5 D5 A4 D5 F#5 A5 E5 A5 E5 C#5 A4 C#5 E5 A5 G5 F#5 E5 D5 B4 D5 E5 F#5 E5 C#5 B4 G4 A4*2 .*2` |
| 1 | fiddle | `F#5 A5 F#5 D5 A4 D5 F#5 A5 E5 A5 E5 C#5 A4 C#5 E5 A5 G5 F#5 E5 D5 B4 D5 E5 F#5 E5 C#5 B4 G4 A4*2 .*2` |
| 1 | fiddle | `A4 C#5 E5 C#5 A5 E5 C#5 E5 G4 B4 D5 B4 G5 D5 B4 D5 A4 C#5 E5 F#5 G5 F#5 E5 C#5 D5 B4 G4 B4 A4*2 .*2` |
| 1 | fiddle | `A4 C#5 E5 C#5 A5 E5 C#5 E5 G4 B4 D5 B4 G5 D5 B4 D5 A4 C#5 E5 F#5 G5 F#5 E5 C#5 D5 B4 G4 B4 A4*2 .*2` |
| 1 | fiddle | `F#5 A5 F#5 D5 A4 D5 F#5 A5 E5 A5 E5 C#5 A4 C#5 E5 A5 G5 F#5 E5 D5 B4 D5 E5 F#5 E5 C#5 B4 G4 A4*2 .*2` |
| 1 | fiddle | `F#5 A5 F#5 D5 A4 D5 F#5 A5 E5 A5 E5 C#5 A4 C#5 E5 A5 G5 F#5 E5 D5 B4 D5 E5 F#5 E5 C#5 B4 G4 A4*2 .*2` |
| 2 | flute | `.*64` |
| 2 | flute | `.*64` |
| 2 | flute | `E5*4 C#5*4 D5*4 B4*4 E5*4 G5*4 F#5*4 E5*4` |
| 2 | flute | `E5*4 C#5*4 D5*4 B4*4 E5*4 G5*4 F#5*4 E5*4` |
| 2 | flute | `F#5*4 A5*4 E5*4 C#5*4 D5*4 B4*4 C#5*8` |
| 2 | flute | `F#5*4 A5*4 E5*4 C#5*4 D5*4 B4*4 C#5*8` |
| 3 | bass | `A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 .` |
| 3 | bass | `A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 .` |
| 3 | bass | `D2 . A2 . D2 . A2 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 .` |
| 3 | bass | `D2 . A2 . D2 . A2 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 .` |
| 3 | bass | `A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 .` |
| 3 | bass | `A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 .` |
| 3 | bass | `D2 . A2 . D2 . A2 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 .` |
| 3 | bass | `D2 . A2 . D2 . A2 . A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 .` |
| 4 | drum | `A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3` |
| 4 | drum | `A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3 A2 .*3` |
| 5 | tabor | `.*64` |
| 5 | tabor | `.*64` |
| 5 | tabor | `. . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3 . . A3 . . . A3 A3` |
| 6 | pad | `.*64 .*64` |
| 6 | pad | `A3+C#4+E4*8 G3+B3+D4*8 A3+C#4+E4*8 G3+B3+D4*8` |
| 6 | pad | `A3+C#4+E4*8 G3+B3+D4*8 A3+C#4+E4*8 G3+B3+D4*8` |
| 6 | pad | `D3+F#3+A3*8 A3+C#4+E4*8 G3+B3+D4*8 A3+C#4+E4*8` |
| 6 | pad | `D3+F#3+A3*8 A3+C#4+E4*8 G3+B3+D4*8 A3+C#4+E4*8` |
| 7 | bell | `.*64` |
| 7 | bell | `.*56 A5+E6*8` |
| 7 | bell | `.*64` |
| 7 | bell | `.*56 A5+C#6+E6*8` |
