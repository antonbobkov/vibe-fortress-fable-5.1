# T-1715 — The trials for a goblin hold take fifteen seconds to stand

**Closed:** 2026-12-26.

**Source:** speed audit of 2026-12-26 · **Severity:** medium: it is the raid whose odds matter most · **Size:** M (what is tried, and how it is shown) · **Needs:** nothing · **Status:** open

## What was seen

The send screen, from the key to the figures, on four virtual cores with two threads fighting:

| Place | The first figures (12 trials) | All |
|---|---|---|
| lair | 1.8 s | 3.8 s (48) |
| steading | 3.5 s | 9.1 s (48) |
| goblin hold | 9.3 s | 15.3 s (24) |

Every change of the party, of how they go in, or of when they turn back asks for trials of its own; those of an order tried before are kept while the screen is open. A player who weighs three parties against a hold waits three quarters of a minute.

A trial of a hold is a fight of up to 3,600 ticks, half as many again as anywhere else. A third thread was tried in T-1652 and gained nothing on four virtual cores. The fight itself has no one dear part left: over twenty fights its time is spread thin, and making the film cheaper gained under one part in a hundred.

## What to do

One of these, or both:

- Show the first figures after six trials for a hold, said as roughly as six allow, and let them firm up.
- End a trial once its end is settled: nobody of one side is left who can fight.

## Done when

A hold shows its first figures within four seconds on the same machine.

## What was done

On four virtual cores (Actions run 51933572566, medians of four passes, seconds from the key; this machine's hold took 8.2 s to the twelfth trial, the audit's 9.3):

| Place | First figures, before | First figures, now | Twelfth trial, now | All, before | All, now |
|---|---|---|---|---|---|
| lair | 1.7 (12 trials) | 0.6 (6 trials) | 0.9 | 3.7 | 2.4 |
| steading | 3.2 | 1.3 | 2.0 | 7.8 | 5.7 |
| goblin hold | 8.2 | 3.2 | 5.3 | 13.8 | 9.2 |

- Figures show after six trials, everywhere, and say how rough they are ("Only 6 tries of the storm: a rough idea", "about 2", "none so far"). At twelve the words firm up, each in its place.
- The threads are started, and have read the game in, when the raids are looked at, and are kept for a minute.
- The first order is tried at once; only a change waits for the next key.
- While trials run and nothing is pressed the window is drawn four times a second, and a portrait is drawn once and copied: drawing took the processor from the fights.
- A fight asks for its lines of fire many at a time (6% of a fight). 390 fights of ten kinds were compared before and after, result and film: all the same.

**A trial is not ended early.** After the last foe is down a won fight still has 20 to 45% of its ticks, and in them it is settled who bleeds to death, who is freed and what is carried out. A fight that turned back has no such end.
