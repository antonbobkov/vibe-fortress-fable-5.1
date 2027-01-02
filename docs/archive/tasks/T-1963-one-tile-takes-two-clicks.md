# T-1963 — One tile takes two clicks, and the first looks as if it had done it

**Closed:** 2027-01-01.

**Source:** [play-test 77](../../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** low to medium · **Size:** S · **Needs:** nothing; 1 picked, and a workshop leaves the hand once placed (2027-01-01) · **Status:** done

A box is drawn with two clicks or a drag. For a single tile (a gap for a door) the first click only sets the corner, and the row below says "Dig 1x1 (1 tiles), priority 5", which reads like "done". I marked two door gaps so, went on to the next panel, and both were gone. 115 tiles behind them waited four days.

Ways:

1. The row says what is missing: "Dig: click the other corner, or the same tile again for one." Proposed, it only costs words.
2. A double click marks the one tile.
3. Leaving the tool with one corner set marks that tile. Against it: a slip would dig.

A cousin of it: after a workshop is placed the same workshop stays in the hand, and the next click on the map sets up another. It happened twice. Walls and furniture want that, a workshop hardly ever.

**Done when:** the owner has picked; "1 tiles" is "1 tile"; unit test.

## Progress

Done: way 1, and a workshop leaves the hand.

- After one click the row says "Dig: click the other corner, or this tile again for just one · [Esc] lets go"; with the pointer elsewhere "Dig 5×3 (15 tiles), priority 5 (normal) · click the other corner".
- "1 tile" for one, in every line that gives a box's size.
- A click that has placed a workshop lets go of it; `Shift`+click keeps it, and the row says so. Walls, furniture, floors and `Enter` are as they were.
- **Test:** `test/unit/ui/t1963-one-tile.test.ts`.
