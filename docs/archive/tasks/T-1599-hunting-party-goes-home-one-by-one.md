# T-1599 — A squad sent to kill goes home one by one

**Closed:** 2026-12-24.

**Source:** [play-test 39](../../../reports/audits/2026-12-24-playtest-39.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Five archers on Active, with an order to kill a wolf some 50 tiles from the hall, at the Calm alert. On the way out one turned back for a chat, one for a comfortable seat, one lay down to sleep. Ragnvald came to the wolf alone, was bitten, and lay in the snow for a day. On the first hunt it was Ragnvald who went home to sit down, with all the arrows.

In spring I gave the same order at the Watch alert. Three of the five stayed together, and both wolves were dead in ten hours.

Nothing says that the alert makes this difference. The panel showed the order, and "2 fighting".

## Why

`10` § Behavior selection, step 5: duty holds a soldier against its everyday wants only while it is engaged, or while an explicit order stands *during a `watchful` or `hearth` alert*. A kill order at Calm holds nobody, whatever the way.

## How to reproduce

Load `A14-revenge` in `out/t-playtest-39-saves/` (Winter 26), set The Cold Bolts to Active, order a kill on a wolf, run a day. Again with the alert at Watch.

## What to do

One of these; my pick is A.

- **A.** A kill order holds the soldiers it sent as an order at Watch does, for one watch, once they are on the way. They eat and drink before they go.
- **B.** The kill order's line says it: "At Calm they still leave to eat, rest and talk: Watch [2] keeps them together."

Either way the squad could wait for each other: the first to arrive fought alone each time.

## Done when

A squad sent out at Calm arrives as a squad, or the player has been told why it does not.

## Decision

Option A, and the squad gathers.

- A kill order at Calm holds those it sends for one watch from when they set out. Hungry or thirsty ones eat and drink first. Past a hold mark they still serve a need, and a wounded one still goes to its bed.
- The first within 14 tiles of the creature waits for the others, 200 ticks (four hours) at most. The wait ends when a foe goes for one of them. It does not wait for those asleep, down or in bed, nor for a raider.
- The panel says "in sight of it, waiting for the others".

Replays at Calm, one run each, with the ticks at which the archers came within 14 tiles of the wolf:

- `A12-wolves`. Before: 378, 1369, 1419 and never; Ragnvald fought alone and bled to death. After: 277 to 421, all four went in together and killed the wolf, and another died after it. But Ragnvald took one bite, lay where he was for the medic's bandage (17), and bled to death 700 ticks later: a third wolf killed the medic on her way to him, while his comrades had gone home to sleep. Two dead, where there was one.
- `A14-revenge`. Before: Ragnvald alone, who killed the wolf and was carried off unconscious. After: four of the five within 372 to 563. Magnhild then left to sleep, past her hold mark, and Thorin, who had slept and drunk first, was still on the way when the wait ran out. Three fought, the wolf died, nobody was hurt badly.
