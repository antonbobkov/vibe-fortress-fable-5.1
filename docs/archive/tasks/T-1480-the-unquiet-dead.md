# T-1480 — Unquiet dead: build the owner's picks A, B, C and E

**Closed:** 2026-12-23, in f94fe15d8.

**Source:** owner, 2026-12-23: implement [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html); "don't treat it as a strict spec, adjust as needed" · **Size:** L (T-1481 to T-1495) · **Needs:** T-1481 to T-1495 · **Status:** in progress

## What

Burial that counts, the dead who linger when they are neglected, three kinds of old ground, and one Gloam bone-caller. The design page is the starting point; the specification written by each task is the rule.

## Decisions

1. The design's own answers stand for its open questions (section 13): the Gloam may raise a named dwarf's body; the vision's line becomes "the hall raises no one"; the mere has an end; the revenant is on every Old Battlefield and the bone-caller only at schedule peril 4; a lingerer is useful for one season; the two new traits may move the world maps of existing seeds.
2. Looks are built with the design's provisional glyphs and colours, in data, beside the mock-ups (T-1481) and not after them. The owner's picks then change rows, not rules. Since the [mock-ups](../../../reports/designs/2026-12-23-the-unquiet-dead-mockups.html) are done, every part is built with that page's picks and its sprites (`sprites.diff` beside it).
3. An agent may depart from the design where the code or play says so. It writes what it did into the spec and one line into its work file's Decision. It asks nobody.
4. The land of C2 and C3 (T-1489, T-1491) is built together, since both touch the trait table and the generation stages. It reaches master only with its keeper and its mist nights, so no release has graves without a keeper.
5. New rows go at the end of `row-order.md`. Where two branches both added rows, master's come first and the later branch's after them.
6. Not built: unhallowed ground, the oath, the ossuary, the fallen hall.
7. Building is tested lightly this week; the measurements are T-1495, before the feature counts as done.

8. Closed 2026-12-23 with everything built, live and measured. T-1481 (the owner's picks among the mock-ups) stays open by itself: a pick changes rows, not rules.

## Order

First: T-1481, T-1482, T-1483 with T-1484, T-1485, T-1489 with T-1491. When T-1482 is on master: T-1486, T-1487, T-1490, T-1492, T-1493. Then T-1488 and T-1494, and last T-1495.

## Done when

T-1482 to T-1495 are closed.
