# T-1109 — Raiders' name tags are cut by the feed's cards

**Closed:** 2026-12-10, in 4e18e77d.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

During a raid the alert moment (24 § Graphical interface › The alert moment) tags each raider in view with its name. A tag that would lie over the minimap or the level gauge is left out (`BannerScene.avoid`), but the feed's cards, which stand in the map's top left in the same moments, are not avoided: on `played-halls` at 1920 × 1080 the tags "gloam archer" and "gloam warrior" are drawn half under the first card ("m archer", "loam warrior"), and at 1280 × 800 a "hillfolk bandit" tag sits on the card's edge.

- Reproduce: `npm run record -- --fixture played-halls --scene sulk --center 24,15,26 --ticks 30 --out out/x.png --keep out/halls.deepholm`, then `npm run screenshot -- out/halls.deepholm --screen --display graphics --window 1920x1080 --steps 80` (the tags by the gatehouse at the top, under the "drink is outside the locked doors" card).

## What to do

- Add the feed's cards in view to the boxes `BannerScene.avoid` keeps tags off, or move a tag that would fall under a card to below it (the nearest free place on the raider's side); keep the rule that a tag never covers the minimap or the gauge. 24 › The alert moment.

## Tests

Unit: with a card over a raider's tag place, the tag is not drawn under the card (left out or moved, by the choice made); with no card it is drawn as now.

## Decisions

- Moved, not left out: the fortress hands the banner the feed's card rects of the frame (`FeedPanel.cardRects`), and a tag under the banner or a card goes down to the row under it, repeatedly, while that row is above the raider's feet, so it lies between the card and its raider. A tag with no such row is not drawn. The minimap and gauge rule is unchanged (left out).
