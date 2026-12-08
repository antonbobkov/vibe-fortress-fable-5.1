# T-919 — more music: ten new tunes, three instruments, a victory and a lament

**Closed:** 2026-12-07, in fbbc9768.

**Source:** the owner's request, 2026-12-07: "add more music" · **Size:** M · **Needs:** — · **Status:** open

## Why

The fortress had four pieces in its round, danger one and the menu one, so a long game heard the same few minutes again and again, and a siege always the same 46 seconds.

## What was added

Ten tunes, all written for Deepholm (none transcribed or adapted), in [music.md](../../03-content/music.md) § Tunes and § Scores:

| Tune | Role | Mood | Mode, tempo | Length |
|---|---|---|---|---|
| Pick and Hammer | fortress | work song: the horn calls, the flute answers, a hammer on the drum and a clink on the anvil | D mixolydian, 132 | 2:07 |
| The Stone-Haulers | fortress | hauling song: the viol calls low, the horn and then the flute answer | E dorian, 112 | 2:17 |
| The Ale-Kettle Jig | fortress | merry 6/8 dance for the dining hall, fiddle, then flute in thirds | D major, 252 | 1:36 |
| Where the Glowmoss Grows | fortress | slow cavern piece: the bell over the lyre, the raised fourth | F lydian, 120 | 2:08 |
| The Lamps of Home | fortress | gentle evening waltz, flute then viol | Bb major, 150 | 2:05 |
| Drums at the Gate | tense | drums, a viol ostinato, a defiant horn, ends on the dominant | C harmonic minor, 176 | 1:27 |
| Hold the Breach | tense | 7/8 fight in the halls, fiddle then horn, a tolling bell | D phrygian, 168 | 1:40 |
| Songs Under Stone | menu | a hymn: flute, then the horn with the flute above | G aeolian, 120 | 1:52 |
| The Gate Holds | victory | a short fanfare | C major, 160 | 0:18 |
| The Empty Seat | lament | the viol sings it, the flute answers; ends on D major | D minor, 100 | 1:36 |

The fortress round is now nine pieces (about 15 minutes of music), danger three, the menu two. New rows number after the old ones ([row-order.md](../../03-content/row-order.md)); the fortress round goes in the table's order, so the new pieces follow the old.

Three instruments: `fiddle` (cave fiddle, a sawtooth filtered at 1500 Hz), `viol` (deep viol, a bowed sawtooth filtered at 900 Hz) and `tabor` (hand drum, a short sine knock). Rendered, the new fortress pieces are 1 to 3 dB louder in RMS than the old ones (-15.7 to -18.0 dBFS against -18.5 to -20.6), fuller in their parts (the scores swap the harp for the softer lyre in the slow pieces so the melody leads).

## Rule change: two new roles (24 § Music)

- **A siege beaten.** When the danger ends and the last siege to end was beaten (`RaidEnded` of `repelled` or `wiped`), the `victory` tune plays after `MUSIC_CHANGE_GAP_S` in place of the silence, and the whole silence follows it. A siege that ended otherwise plays none; a victory not heard when the danger ends (music off) is let go.
- **After a death.** After a dwarf of the fortress dies (`CreatureDied`, faction `fortress`, the dwarf's species), the next fortress piece to start is the `lament`. The playing piece is not cut; several deaths make one lament; after a beaten siege the victory comes first; the round then goes on where it was. A new or loaded fortress owes neither.

`TenseWatch` notes the moments from the events it already reads (plus `CreatureDied`), `MusicDirector.update` takes them, and `Music.reset` (called where the game reset the watch) forgets them. The music still never submits a command or draws on a simulation stream; a test runs one world with the music fed and playing and one without and finds the same world hash.

## Listening

`npm run music:render -- <out-dir> [tune-id ...]` (`scripts/render-tunes.mjs`) renders tunes to 16-bit stereo WAV with the instrument model of `src/platform/audio.ts`: the oscillators (a polyBLEP sawtooth for Web Audio's band-limited one), the low-pass biquad with Q 0.5 dB, the envelope as the AudioParam calls shape it, a chord sharing its voice's level, and the cave reverb from the same noise impulse, normalized as a ConvolverNode normalizes. It mixes at the loudest volume and reports the peak and RMS.

## Tests

`test/unit/ui/t919-more-music.test.ts`: the tunes and instruments; the watch's moments; the director's victory, lament and their order; the music end to end; the same world with and without the music.
