# T-1112 — A siege's name tags pile into one another

**Closed:** 2026-12-10, in 57e3cb10.

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

24 › The alert moment gives each raider on the view's level a one-row `danger` tag over it. Nothing keeps two tags apart. A raid of six stands in a loose line and its tags read; a siege does not. In the fourth play-test a siege of 26 (38 hostiles on the map with the raid that followed) massed round a locked gatehouse, and its tags stacked into one block of garble: "gl gl g gloam  gloam hexer", "g glo   icklock r r", "g  am warrior r". Each tag is drawn over the one before it, so most words are cut and the hostiles' icons fall in the middle of names. The block covers the crowd it names: the siege, the moment the alert is for, is the hardest picture to read. Checked again after T-1109 (merged at `8ab54e72`): the tags now sit clear of the feed's cards, and still pile up ("g  am warrior r", "g gloam warrior"). A Gloam raid of 16 on the larger fortress (`three-years-p2-3`, day 225) does the same with three or four tags.

- Reproduce: the play-test's `three-years-p4-1` save at the siege (the probe `test/perf/gfx_pt4_late_saves.test.ts` on `measure.yml`, `GFX_PT4=1 GFX_PT4_SEED=three-years-p4-1 GFX_PT4_PERIL=4`, file `three-years-p4-1-siege-d190-later.deepholm`), then `npm run screenshot -- <save> --screen --display graphics --window 1920x1080 --at 28,10 --z 32`.

## What to do

- Lay the tags out so none covers another: draw them nearest the view's centre first, and leave out a tag whose row and columns meet one already drawn (its raider is in a crowd that another tag already marks).
- Where several raiders of one kind stand together, one tag may name them with a count ("gloam warrior ×12"), as the map's stack count does; decide which reads better in the siege picture and write it in 24 › The alert moment.
- Keep the rules T-1109 added (no tag under the feed's cards) and the minimap and gauge rule.

## Tests

Unit: a scene of 20 raiders in a 5 × 4 block draws no two tags whose cells meet, and every tag drawn is whole (its name not cut by another). A raid whose tags never meet draws them as before.

## Decisions

- Counted and stacked, not a tag a raider: `layTags` (`ui/graphical/banner.ts`) takes the raiders nearest the map view's middle first. A raider whose tag would meet a tag of its own kind (same name), or lie on the row just above or below it across the same columns, is counted on it ("gloam warrior ×12", `ui.banner.tag_count`), while the longer words meet no other tag. Otherwise its tag keeps its own row when free; when that row is taken it is counted on a tag of its kind within `RAIDER_TAG_STACK_ROWS` (2, *unmeasured*) rows across the same columns, else it stacks on the first free row up to 2 above, then 2 below; with none it is left out (the raider keeps its rings). "Meet" is sharing a cell, or one row with no blank cell between; tags on adjacent rows stack. Tags are drawn in the raiders' order, so a raid whose tags never meet draws exactly as before.
- In the play-test's siege (`three-years-p4-1-siege-d190-later`, 1920 × 1080, centred on 26,2,32) the 38 hostiles read as 11 whole tags: each kind of each party with its count ("gloam warrior ×11", "gloam archer ×5", "trollkin ×2", "gloam picklock"). The T-1109 rules (no tag under the banner or a card; none over the minimap or the gauge) are unchanged; a tag over the minimap is still left out, not stacked.
- The Legend's row reads "the tag over a raider names it, and how many of its kind stand with it (×12)".
- T-1109's test put every raider's feet on one spot and expected each tag on the row under the card; with the tags no longer drawn over each other, the first is there and the stacked ones under it (expectation changed).
