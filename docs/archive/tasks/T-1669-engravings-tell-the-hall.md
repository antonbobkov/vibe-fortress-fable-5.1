# T-1669 — An engraving shows nothing

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 8 · **Severity:** to decide · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Half the hall carved the floor and the walls of the new hall for weeks. I went to see what they had made. Look says "Sandstone floor, smoothed, engraved". That is all, on every tile.

This hall had things to carve: Steinar Copperstair counting the bats, nine goblins who found no way in and burned the refuse, the cats that take eight rats a season. The Legends page knows some of them.

## Why

An engraving has a `motif`, and it is always 0 (`src/systems/terrain/producer.ts`; `docs/02-systems/03-terrain-and-mining.md`).

## What to do

The motif becomes one of the hall's own moments, drawn from what the Legends already keep: a raid driven off, a dwarf lost, a cavern seen, a feast, a beast, and for a young hall mushrooms, beards and tankards. Look says it in one sentence, with the carver: "Runa Ashmark carved nine goblins before a shut wall. They look cross." The picture on the map stays as it is.

One moment is carved a few times at the most, so that a wall reads as a row of different ones.

## How to reproduce

`f-sp1y3` in `out/t-playtest-44-saves/`, the hall round (64,21,z24).

## Done when

The owner has said yes, and Look on ten engravings of one hall tells at least five different things that happened there.

## Decision

2026-12-25, orchestrator: yes. The hall's own moments from the Legends; the picture on the map stays. A great room should read as a row of different scenes.
