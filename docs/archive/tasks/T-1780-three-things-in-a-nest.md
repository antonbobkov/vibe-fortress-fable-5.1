# T-1780 — A magpie takes gems day after day, and nothing says that they lie loose

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 9 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Fourteen thefts from Summer 4 to Autumn 8, Year 2, each an emerald or a diamond of 100 ☼ or so. The first three were a delight: the nest shines in its fir tree, and "Fell the tree" gives it all back. At the fourteenth it was a chore. The birds were marked for the hunt after the first and never shot at, for want of a free bow. The gems lay loose because no stockpile of mine took them.

## Cause

`steals_shiny` in `src/content/creatureHabits.json`: `rest` 1,200 ticks, one day, and no end to a nest. Why goods wait is told only for the wagon and the other containers (`src/ui/goods-wait.ts`).

## What to do

1. A magpie with three things in its nest steals no more until the tree is felled, or the things are gone.
2. The line for its third: "A magpie has taken a diamond cut gem to its nest. It has three things there and is content."
3. Goods worth 50 ☼ or more that lie loose for seven days because no stockpile takes them are told once a season: "6 cut gems lie loose: no stockpile takes them." A click opens the stockpiles.

## Done when

A pair of magpies takes six things at the most, and a player whose stockpiles take no gems is told so before the season is out.

## Decision

As asked, for each bird: its nest is full at three things, one of its own silver ring counted. The filling theft is told even when the day's one note is out. The line of the loose goods is for any thing or stack worth 50, not for gems alone, and a click or `[Enter]` in the log opens Zones, where the stockpiles are.
