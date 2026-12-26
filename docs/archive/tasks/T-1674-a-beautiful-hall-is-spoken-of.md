# T-1674 — A beautiful hall brings nobody

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 6 · **Severity:** to decide · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

By Summer of the second year the hall had a Grand dining hall of 729 with a well over a chasm, carved floors, candles and four statues, a long gallery with pillars, and a carved chamber for the Thane. Its wealth was 5,082 marks, 294 of it buildings. For three seasons nobody came: "not yet wealthy enough (5,916 of 6,000 ☼)".

I ordered 35 stone rings and figurines and some beds, and by the middle of the season the gate was open. Those who came in the first autumn thought "Ate in a grand hall" (+7) within days. So the people see it; the road to the hall does not.

In a region at peril 0 this is the whole game: the hall one builds is the only thing one has to show.

## Why

The gate is wealth alone, 2,000 for each wave so far (`src/systems/immigration/index.ts`). Wealth counts items and a few marks for each building; smoothing, engraving and a room's score count nothing. T-1638 lifts the gate for one spring after a great feast.

## What to do

My pick is A, at every peril. B can come later.

- **A. Word of a fine room.** The best dining hall, hearth hall and gallery each lower the wealth that the next wave asks: Grand by 500, Royal by 1,500. The Population page says it: "Word of the Grand dining hall: 500 less." The newcomers' line names it: "They had heard of the dining hall."
- **B. Somebody comes to look.** Once a year a traveller stops for two nights at a hall with a Grand room, eats, looks round, and says one true sentence of what stands there. In a peaceful region there were no guests in two years.

Renown for raids stays as it is: nobody should be punished for carving a wall.

## How to reproduce

`au1b` in `out/t-playtest-45-saves/`: 84 marks short, 15 content dwarves.

## Done when

The owner has chosen; for A, `au1b` with its Grand rooms draws the wave, and the page says why.

## Decision

2026-12-25, orchestrator: A. B, somebody who comes to look, is for later.

## As built

- There is no gallery: the game has no such zone, and a long corridor is nothing it knows of. The third room that counts is the best of any other kind, a bedroom or a tomb.
- Word lowers the wealth asked and nothing else. The chance and the size of a wave are as before, so a fine hall gets no larger waves, only the ones its wealth was a little short of.
- It works with T-1638: a great feast still asks nothing in spring, and then the newcomers had heard of both.
- **Seeing it coming.** The Population page says how many would come and how long the food lasts with them, red under 14 days. Five days before the season turns the log says it once if the food is that short.
- `au1b`: 5,834 ☼ of 5,500 asked (was 6,000), about 3 would come, food for 50 days.
