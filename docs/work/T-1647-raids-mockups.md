# T-1647 — Mock-ups of the far map, the panel, the send screen and the tale viewer

**Source:** [the dwarf raids, detailed](../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** M · **Needs:** nothing · **Status:** open

## What to do

§ 10, § 5.2, § 5.10. A page with choices for each, in the game's own pixels, for the owner to pick from. Nothing waits for it.

## Done when

The page is shown to the owner and the picks are recorded.

## Mock-ups

The page: [our raids, mock-ups](../../reports/designs/2026-12-25-raids-mockups.html), 2026-12-25. The code that drew it is on the branch `t-raids-mockups-code` (`test/mockups/T-1647/`), not for master. The owner has not picked yet.

| # | Choices | Suggested | Why |
|---|---|---|---|
| 1. The far map | A the world map as it is · B close up, 32 px a region · C drawn by hand on parchment | B | names and days stand on the map; at A's 14 px the marks are tiny; C needs a look of its own and has no ASCII form |
| 2. The panel "Our raids" | A three tabs · B one page · C ordered by what the hall lacks | B | who is away, the places and the last tales at a glance; a long list has to scroll |
| 3. The send screen | A in the side panel · B one wide window over the hall · C two steps | B | all three questions and the odds in one view; the worst case has its own red box beside the button |
| 4. The tale viewer | A the map view in a brass frame, the tale in the side panel · B a book · C small pictures of the moments along the foot | A | works like the game's own map view, and has room for how each dwarf is doing |
| 5. The marks | A the place itself · B round plates · C who lives there | A | read without learning; B is easier to find on busy land; C is lost on the map |

## Changed from the design

- The send screen suggested is a window of its own, not the side panel of § 5.2 (choice A is that panel).
- The far map suggested is drawn at 32 px a region, not at the embark map's 14 px (choice A is that map).
- The panel suggested is one page, with the old tales on a page behind `[a]`.
- ASCII mode: the goblin hold is `π`, since the game's font has no capital one.
