# T-1561 — A dwarf that places a coffin shuts itself in behind it

**Source:** [play-test 36](../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Twice in one season (Solveig, then Njal Cragcloak): a dwarf set down a coffin in a row of a tomb and stood on the wrong side of it, in a corner closed by the coffins. The warning named each of them and where, and said to open a way: good. The way out was to take a coffin apart again.

## Why

The job stands on any side of the place that it reached. 14 moves a creature off the tile that a building closes, but nothing asks whether the builder can still get home from where it stood.

## What to do

For every building whose tile is impassable when it is done: of the tiles to stand on, those that keep a way home afterwards come first, and a job with none waits and says so ("placing it here would shut Solveig in"). The planner could also say it when the last site of a closed row is laid. It changes hashes where such a place was chosen.

## How to reproduce

A tomb 3 wide and 4 deep with one door; coffins planned on the whole middle row. The dwarf that sets the last one from inside is shut in.

## Done when

A test with that tomb ends with the dwarf outside.
