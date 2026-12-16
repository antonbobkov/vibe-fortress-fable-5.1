# T-1241 — In graphics mode a workshop panel or the Build list throws the map 290 px left

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 2) · **Size:** M · **Needs:** — · **Status:** open (look: mock-ups first)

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
