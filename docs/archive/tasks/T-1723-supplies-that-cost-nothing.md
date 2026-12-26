# T-1723 — "Needs 42 drinks. The hall can spare 41": a raid refused for food it does not cost

**Closed:** 2026-12-26.

**Source:** [play-test 49](../../../reports/audits/2026-12-26-playtest-49.md), finding 2 · **Kind:** a rule to change (to decide) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

From Summer 12, Year 3 to Spring 7, Year 4 the hall could not send anybody. It held about 300 drinks for 63 dwarves and was not in want. The screen asked for 14 days of drink for all who stay, and then for the party's own.

- With 41 drinks to spare and 42 needed, the raid waited a day.
- **Thirteen soldiers were easier to send than seven**: 329 drinks against 350, because only those at home are counted for the 14 days.
- Twelve newcomers in spring raised the bar by about 60 drinks in one night.

The summer and autumn are the only time for raids at this peril, so the refusal took two of the year's three seasons.

## Cause

`src/systems/sorties/rules.ts`, near line 219. The party's food is counted by the same measure as food at home. Seven dwarves eat as much on the road as they would have eaten in the hall, so their going costs the hall nothing, or very little.

## What to do (own pick first)

1. Refuse only when the larder cannot fill the packs. When less than 14 days would be left, say so as a warning in the same place: "The hall has 9 days of drink left."
2. Or keep the refusal at a lower number, 5 days, and count everybody, so that a larger party is not easier.

## Done when

A hall with 300 drinks and 63 dwarves can send seven, and the screen tells it what is left.

## Decision

The first pick. The warning stands over "Home by", where the refusal stood, a line each for food and for drink, and under a day: "The hall has not a day of drink left." The days are for those at home and a guest, with the party's food already packed. The screen no longer says what "can be spared", but what is there: "42 of 300".
