# T-1179 — A tile of two or more things wears a grey rock heap: felled logs read as stones, a stockpile as rubble

**Closed:** 2026-12-13, in ad1eab1c.

**Source:** [play-test 10](../../../reports/audits/2026-12-13-playtest-10.md) § 1 · **Size:** S · **Needs:** — (option A, picked by the orchestrator 2026-12-13) · **Status:** open

## Why

23 § Items: "several items on a tile add a small heap behind the top one (the generic heap in `gray`)". The heap is three grey lumps, so it reads as stones whatever lies there:

- **The first season.** A woodcutter's logs lie two or three to a tile where the trees fell. Each such tile is a log with a pile of grey rocks behind it, so the meadow round a new fortress looks stony (`out/t-playtest-10-shots/x-logs-z4-frames/000.png`, the scripted fortress on day 22: 42 tiles with items hold several, 37 of them only logs).
- **A grown fortress.** In the reference fortress 7,223 of the 7,227 tiles with items hold several: every stockpile tile is a barrel, a block or a log with the same grey heap behind it (`c11-ref-farms-frames/020.png`, `c09-ref-shops-z3-frames/030.png`). The repeated heap, more than anything else, makes the stockpiles read as rubble, and the dwarves walking through them are hard to pick out.

## What to do

Mock-ups first (`out/t-playtest-10-shots/m-heap-*`, made by a throw-away patch of `itemLayers`), then the owner picks:

- **A.** The heap is a second copy of the top item, behind it at the heap's offset: two logs, two barrels, two blocks (`m-heap-A-logs-frames/000.png`, `m-heap-A-stock-frames/000.png`). Reads as "more of this"; on a tile of mixed things it says more of the top thing than is true.
- **B.** The heap keeps its shape but takes the top item's colour (its material's or its row's), not `gray` (`m-heap-B-logs-frames/000.png`, `m-heap-B-stock-frames/000.png`). Quieter; the lumps still read as lumps.
- **C.** A for a tile whose items are all one kind (the felled logs, a stone stockpile), B for a mixed tile. The scene would say whether the rest are the top item's kind (`SceneItem.more` becomes a kind: none, same, mixed).
- **Today:** `m-heap-now-*`.

Glyph mode unchanged (its `+` count rule is its own).

## Spec

23 § Graphical mode › Items (the heap's sentence); `render/scene/types.ts` `SceneItem` if C.

## Tests

Unit (`test/unit/render/iso/`): a tile of three logs draws no `gray` heap (A: two log pictures; B: the heap in the log's material colour); a tile of one item draws one picture, as now. Graphics goldens with stockpiles (`iso-reference-*`, `iso-played-*`) re-recorded and named; glyph goldens byte-identical.

## Decision

**A, built.** A tile of two or more things draws the next of them behind the top one, at the heap's offset (`HEAP_OFFSET`, 5 px right and 4 up), as that thing is drawn on its own: its picture, its pile, its container's state, the dead as themselves. The generic heap in `gray` is gone from the items layer (it stays the fallback picture of an item row with no art).

- **Mixed piles: the next thing, not a copy of the top.** The thing behind is the next by step 5's order (corpses first, then the highest value, ties to the lowest id) among the tile's items other than the top one. So two logs lie as two logs, a log under a sword as a log behind a sword, logs of two woods as two logs in their woods; a tile of one kind (the felled logs, a stone stockpile) looks exactly as mock-up A, and a mixed tile says nothing untrue. Chosen over "a copy of the top item" (the work file's caveat: it says more of the top thing than is true) and over C (B's tinted lumps for a mixed tile), which keeps a second look for the same idea.
- **A container and what it holds are one thing.** An item in a container is skipped when the container is the top thing, and the container when the top item is in it, so a full barrel alone is one barrel (drawn `full`), not two.
- The scene decides it (`SceneLayers.behind(i)`, 23 step 5's rule on the rest of the tile), asked only by the iso items layer when it builds a tile with `more`; the glyph mode is unchanged (its `+` and grey background rule is its own).

## Pictures

`out/t-gfx-heap-shots/t1179/`: `stock-z{1,2,3}-{before,after}.png` (reference fortress, the stockpile field at 30,8,27), `logs-z{1,2,3}-…` (the scripted fortress's day 22, felled logs at 19,2,32), `wagon-z{1,2,3}-…` (`pt10-a` day 14, the wagon and the felled trees round it at 93,48,28).

## Progress

Built and closed on `t-gfx-heap`: CI run 49136077035 green (e2e: 59 passed). The reference stockpile's tiles are mixed (a barrel, a log or a block with another kind under it), so they now show their real second thing, not a doubled top as the throw-away mock-up A did.
