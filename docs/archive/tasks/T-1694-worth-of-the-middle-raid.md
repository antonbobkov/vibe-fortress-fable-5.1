# T-1694 — "About 230 ☼", and the mounds bring 340

**Closed:** 2026-12-25, in 9a698ad33.

**Source:** T-1654, the worth measured · **Severity:** minor · **Size:** S · **Needs:** T-1683 · **Status:** open

## What was seen

The send screen adds up the goods that came home in at least half of the trials. Over 48 orders on eight kinds of place that sum is within a quarter of what the middle real raid brings in 43. Where many different things may come home, each in less than half of the raids, it says too little: a sneak on six mounds shows 228 ☼ and 300 ☼ where the middle raid brings 336 and 408, and one on a hoard drake by six green dwarves in iron shows nothing where the middle raid brings 480.

And it is one number where there are two ends. The sneak of seven trained dwarves on the drake shows 2,088 ☼ on one screen and 528 on the next, because half of the raids bring a hoard and half bring crumbs.

## How to reproduce

`test/perf/t1654_worth_honesty.test.ts`, read with `scripts/raid-worth-honesty.mjs` (run 51881214329).

## What to do

Own pick: `reckon` takes the worth of each trial and gives the middle one of those that brought something, and how many did. The line reads "About 340 ☼, in 41 of 48 tries." The list of goods stays as it is.

## Done when

On the same 48 orders the worth shown is within a quarter of the middle raid that brought something in all but two or three.
