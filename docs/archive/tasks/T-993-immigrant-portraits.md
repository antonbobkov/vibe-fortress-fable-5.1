# T-993 — Graphics: the immigrants' line shows the newcomers' portraits

**Closed:** 2026-12-09, in d63afb6e.

**Source:** [T-959's work file](T-959-gui-portraits-units.md) · **Size:** S · **Needs:** T-958 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

24 § Graphical interface › Portraits lists the immigrants among the places portraits appear. The immigrants' line ("Vigga Pinegate (Farming 5) … have come to join the hall", `announcements.ts` `immigrantsLine`, the `ImmigrantsArrived` event's `ids`) is drawn by the log strip and the Log panel, which T-959 did not own; the Population panel records no wave's members, so T-959 showed the whole fortress there instead.

## What to do

- In graphics mode the log card (T-958) and the Log panel line of an `ImmigrantsArrived` with named newcomers put each newcomer's portrait (`markPortrait` from `src/ui/graphical/portraits.ts`) before its name, as the Military members line does; a counted wave (more than `LOG_IMMIGRANT_NAMES`) shows none.

## Tests

Unit: the line records one portrait per named newcomer in graphics mode and none in glyph mode; its words are the glyph line's.

## Decisions

- The line keeps its newcomers: `LogLine.named` (set for `announce.immigrant_named` and `announce.immigrants_named`), saved with the line in `logTail[].named`.
- Drawing (`graphical/portraits.ts`: `namePortraitText`, `markNamePortraits`): in graphics mode each newcomer's name, by its name now and in order, gets the dwarf's glyph and a no-break space before it, and that cell a one-cell portrait, as the Military members line does. The log strip's card, the Log panel and the feed's card over the map (the line is an alert) all do it; the Log panel's filter still matches the words as shown in glyph mode.
