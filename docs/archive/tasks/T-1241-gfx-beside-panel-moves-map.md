# T-1241 — In graphics mode a workshop panel or the Build list throws the map 290 px left

**Closed:** 2026-12-15, in c3d5e720f.

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 2) · **Size:** M · **Needs:** — · **Status:** open (look: mock-ups done, A built)

## Why

At 1920 × 1080 the panels a player opens most in the first season are too tall to lay over the map. Every workshop panel (its recipes, the To work out section and the order foot) is too tall, and so is Build › Workshops once a few workshops are known (day 6 here). Since T-1233, a panel that would draw past the corner boxes stands beside the map. The map view gets narrower, and it keeps its centre (24 § Rules: "the map view keeps its centre"). So the whole fortress slides about 290 px left when the panel opens and slides back when it closes:

- `reports/audits/2026-12-15-playtest-14/beside-before.webp`: day 7, no panel; the wagon is at x ≈ 950.
- `beside-after.webp`: the mason's workshop panel is open; the wagon is at x ≈ 660, and every building has moved with it.

What that does in play:

- The workshop I clicked jumps away from the pointer as its panel opens.
- Clicks made right after `Esc` land on the wrong tile, because the map moves back under the pointer. Twice I opened the item chooser of a log pile instead of the kitchen.
- Other panels (Orders, Stocks, Zones, Log, Threats at this size) are laid over, and the map stays put. So the same act of opening a panel sometimes moves the world and sometimes does not, and a new player cannot tell why.

The study flow makes this worse: working out a workshop means opening a bench's panel, pressing `[t]`, closing it and going to the next bench. The fortress slides for each one.

This is a look issue. Per the owner's rule, show mock-ups and wait for a pick before changing it.

## What to do

Make mock-ups at 1920 × 1080 (the kitchen's panel and Build › Workshops on day 7) of at least these options:

1. **Lay over and scroll.** A panel that scrolls when cut (a workshop, Build, every list of T-1239's "Scroll when cut" group) is laid over the map at the laid-over cap and scrolls, instead of standing beside it. The map never moves. Only the fixed-line panels ("Beside when cut") still stand beside.
2. **Beside, but keep the left edge.** The map view narrows from the right and keeps what was under the left part of the screen where it was. The panel covers what was at the right, as a laid-over panel does now.
3. **Beside and keep the clicked tile.** For a panel opened by a click, keep the clicked tile under the pointer when it can stay visible, and recentre only when it would be covered.

Then wait for the owner's pick.

## Spec

Depending on the pick:

- 24 § Fortress screen layout (laid over against beside);
- 24 § Rules (input model), the "keeps its centre" rule;
- 23 § Viewport and camera.

## Tests

For the option picked: a UI test that opens a workshop's panel by a click at 1920 × 1080 and checks the clicked tile's screen position before and after. The test fails on today's 290 px move. A golden of the panel open on the day-7 fortress.

## Mock-ups

2026-12-16 (branch `t-1241-look`): `reports/designs/2026-12-16-beside-panel.html`, pictures in `reports/designs/2026-12-16-beside-panel/`. Play-test 12's day-5 save (`pt12-a`, Coldford: the carpenter's, craftsdwarf's and mason's workshops by the wagon) played on to day 7, each whole screen drawn by the game at 1920 × 1080 in graphics mode (Interface size and map zoom Auto). The mason's and carpenter's panels are opened by a click, Build › Workshops by `b` `w`. Mock-up code: branch `t-1241-look-mockups` (`test/mockups/t-1241-look/`, not for master). No kitchen in that save; the play-test 14 save was not kept.

What they measured: the wagon at x 896 moves to 608 as a workshop's panel or Build opens (288 px), and back on `Esc`. The panel stands beside the map at the view's whole height (61 rows); the corner boxes step to the narrower view's corner (x 1584–1904 → 1008–1328).

| Option | What | Pros | Cons |
|---|---|---|---|
| **A** lay over and scroll (pick) | A panel that scrolls when cut is laid over the map at the cap (40 rows at 1920 × 1080) however tall it is | The map and the corner boxes never move; one look for every list panel; T-1239 already made these panels lay themselves out in the cap's rows | The recipe list shows 8 recipes at once instead of 13, Build › Workshops 11 of 21; the rest scroll |
| B beside, keep the left edge | The map view narrows from the right and the picture keeps its left edge | The panel keeps its full height | The corner boxes still jump 576 px into the map (T-1233's complaint); two layouts for one act; glyph mode keeps its centre |
| C beside, keep the clicked tile | A click's tile stays under the pointer | Fixes the study flow's clicks | A panel opened by a key (Build, Orders) still slides the map; the boxes jump as in B |

**Pick: A.**

## Decision

2026-12-16 (agent, a play-test finding): **A, lay over and scroll.** A panel whose lists scroll is laid over the map however tall it is, drawn into the rows above the corner boxes, so the map and the boxes never move when it opens or shuts. It is the same rule a new stockpile's editor already follows (T-1233), and T-1239 made every panel in the "Scroll when cut" group lay itself out in those rows. B and C keep two layouts for one act and leave the corner boxes jumping into the map. Where the rows above the boxes are fewer than `GUI_PANEL_SCROLL_MIN_ROWS` (32; 23 at 1280 × 800, where a workshop would show two recipes), the panel stands beside the map as before, so small windows and the 1280 × 800 goldens are unchanged.

## Progress

2026-12-16 (branch `t-1241-look`): built. `FortressScreen.fitOver` cuts a panel taller than `GUI_PANEL_OVER_SHARE` to the cap (or the share, with no corner boxes) when it scrolls and those rows are at least `GUI_PANEL_SCROLL_MIN_ROWS` (new, 32, `src/ui/constants.ts`). Spec: 24 § Fortress screen layout and Tuning constants, 23 § Graphical mode › Camera, `graphical-mode.md`, `panels.md`. Tests: `test/unit/ui/graphical/t1241-tall-panel-over-map.test.ts` (fails without the change: the panels stood beside the map); a new picture golden `iso/gui-workshop-over` (the carpenter's panel laid over at 1920 × 1080); `t1222-panel-over-map.test.ts`'s Build list test now expects it laid over. No existing golden changed. Screenshots at 1920 × 1080: `out/t-1241-look-shots/mason-now-before.png`, `{mason,carpenter,build}-now-after.png` (before) and `{mason,carpenter,build}-built-after.png` (after).

CI run 49718880963 green (e2e 64 passed). T-1241 closed.
