# T-1599 — A squad sent to kill goes home one by one

**Source:** [play-test 39](../../reports/audits/2026-12-24-playtest-39.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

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
