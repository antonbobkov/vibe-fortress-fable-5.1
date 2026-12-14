# T-1166 — Music plays under half the time in a running fortress

**Closed:** 2026-12-14, in 9e37a114.

**Source:** [play-test 9](../../../reports/audits/2026-12-13-playtest-9.md) · **Size:** S · **Needs:** the owner's yes to the new silence · **Status:** open

## Why

The owner's play-test notes say there is too little music. Play-test 9 logged every oscillator the prod build started over 32 minutes of the reference fortress at 4× (music on, volume 50):

- 10 pieces started; they lasted 74 to 125 s.
- The silences between them were 68 to 172 s (`MUSIC_SILENCE_MIN_S` 60 to `MUSIC_SILENCE_MAX_S` 180, drawn evenly).
- Music played **47%** of the time. A silence of two to three minutes after a 90-second piece reads as "the music stopped".

Before this play-test's fix, 4 of the 10 pieces were the lament (three running), because dwarves kept dying; that is fixed on the play-test's branch (a lament never follows a lament).

## What to do

Shorten the silence between fortress pieces to 20–60 s (`MUSIC_SILENCE_MIN_S` 20, `MUSIC_SILENCE_MAX_S` 60, 24 § Tuning constants). With pieces of 60–180 s, music then plays about 70–80% of the time, with a breath between pieces. Keep the whole-silence rule after the danger ends and after a victory as it is (it uses the same draw). Mark the new numbers *unmeasured* until the owner has heard them.

## Tests

Unit (`t919-more-music.test.ts`): with `random` 0 and 1 the next fortress piece starts 20 s and 60 s after the last ends; the existing tests that step by `MUSIC_SILENCE_MIN_S` follow the constant.

## Decision (owner, 2026-12-14)

The silence between fortress pieces is drawn evenly from 20 to 60 s (`MUSIC_SILENCE_MIN_S` 20, `MUSIC_SILENCE_MAX_S` 60), replacing 60 to 180 s. The whole-silence rule after the danger ends and after a victory keeps using the same draw. The numbers stay *unmeasured* until the owner has heard them.

## Progress

Done on branch `t-sound`: the two constants, 24 § Tuning constants. Over an hour of the fortress tunes with a seeded draw (`t919-more-music.test.ts` § T-1166), music played **49%** of the time before (16 silences, mean 116 s) and **73%** after (25 silences, mean 39 s).

Gates: CI 49370503755 green on the merged head (e2e: 61 passed); goldens and world hashes unchanged.
