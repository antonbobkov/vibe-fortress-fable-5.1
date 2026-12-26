# T-1715 — The trials for a goblin hold take fifteen seconds to stand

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
