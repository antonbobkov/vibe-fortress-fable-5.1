# T-1590 — The rime wyrm lies where nobody meets it

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 6 · **Severity:** to decide · **Size:** M · **Needs:** a decision · **Status:** done

## What was seen

Two staged visits. It takes nothing and lies by the water nearest the edge it came from.

- **Wolfgate**, taiga, spring: a corner of the sea froze, 45 tiles from the hall. It was a splendid sight (picture 3) that I found only by the minimap. Four days, and no dwarf went near.
- **Boarvault**, tundra, autumn: the pool was frozen already at -14 degrees. Its warning says "the day is not cold enough for it", at -12.

So its cold met nothing, and there was no choice to make unless I wanted the heart. The fight was easy: four soldiers, nine hours, its 11 blows all missed.

It is the most beautiful of the eight and has the least story.

## What to do

- **A. It chooses the water the hall uses:** a well open to the sky, the bank where the fishers stand, the brook by the fields; else the water nearest the hearth. Then its cold is a price, and fire an answer worth the logs.
- **B. It draws a crowd.** Dwarves off work walk out to look at it from the edge of its cold, and have a thought about it.
- **C. It is not drawn where every water is frozen already**, or its warning there says something else.

My pick is all three; A first.

## How to reproduce

`out/t-playtest-38-saves/X3-lies.deepholm` (Wolfgate) and `Y1-warned.deepholm` (Boarvault).

## Done when

Decided, and a visit costs or gives an ordinary hall something it would name.

## Decision

Decided and built: A, and C in another form. `test/unit/threats/t1572-rime-wyrm.test.ts`.

- It lies by a working well or a fishing zone under the open sky, the nearest to the hearth; else by open water within 30 tiles of the hearth; else, with the water far off or all ice, before the gate. It never picks ice, and keeps to the place it chose. In `X3-lies` and `Y1-warned` it now lies before the gate.
- It is still drawn where every water is ice, since it is met at the gate there. Its warning no longer speaks of the day's warmth: "The far pool froze to the bottom in an hour."
- Turned down: B, the crowd that comes to look. It goes for whoever comes near it.
