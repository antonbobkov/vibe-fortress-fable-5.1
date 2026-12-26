# T-1673 — A channel beside the sea drowns the digger, and nothing warns

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I wanted sand for glass and marked a trench on the beach, one row from the water. The mark was taken like any other. The sea ran in, Gorm Copperfoot drowned, and his pick went down with him. It was one of my two picks.

The death was the best thing that happened in the first year, and I would not lose it. But I learned the rule by it, as I should have learned it from the mark.

## Why

`src/ui/panels/designate.ts` counts what it skips and what cannot be reached, and never looks for water. The build ghost does warn of what a placement would shut in.

## How to reproduce

`au17` in `out/t-playtest-45-saves/`: channel (54–57,12) and (62–67,12) on z27; `au20` is after it.

## What to do

A dig or a channel marked where deep water lies beside or above the tile says so in the status line, before the click and after it: "Channel: 10 designated · 6 beside deep water: it will run in." It is marked all the same; digging a canal is a fair wish.

## Done when

The line stands for the two trenches above and not for a dig beside a shallow stream, with a test for each.

## As built

- Digs, channels, ramps and stairs; water at one of the tile's four sides or over it, and for a channel at a side of the tile below. Only water the hall has seen counts, and ice does not.
- The line stands while the box is drawn, too: "Channel 10×1 (10 tiles), priority 5 · 6 beside deep water: it will run in."
- On `au17` the first trench says "4 designated · 2 beside deep water: it will run in." The second says nothing: a row of rock stands between it and the sea, and the water came to it through the first trench and the pit that both open on.
