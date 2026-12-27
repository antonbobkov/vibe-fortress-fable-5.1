# T-1803 — Rooms wait for a bed beside 13 beds

**Source:** [play-test 58](../../reports/audits/2026-12-27-playtest-58.md), finding 6 · **Kind:** text, small feature · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Eight planned bedrooms waited 22 days for "bed". The hall had 13 stone beds in stock, ordered by me from the list where "Bed" and "Stone bed" stand together. Jobs said "waiting: 1 bed - order at a carpenter's workshop". I found it by looking into a room, and set nine beds by hand.

## Cause

A planned room waits for the kind of bed that it was drawn with (`bedTypes` in `src/ui/panels/rooms.ts` offers the kinds, the plan keeps one). Nothing looks for other buildings tagged `sleep` in stock.

## What to do

1. The waiting line, in Jobs and on the room: "waits for a bed. 13 stone beds lie in stock: [key] uses them."
2. The key changes the bed of every planned room that waits for one.
3. The alert for what has waited long says the same.

## Done when

A hall with planned rooms and only stone beds shows the line and furnishes the rooms after one key.
