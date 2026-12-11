# T-1112 — A siege's name tags pile into one another

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

24 › The alert moment gives each raider on the view's level a one-row `danger` tag over it. Nothing keeps two tags apart. A raid of six stands in a loose line and its tags read; a siege does not. In the fourth play-test a siege of 26 (38 hostiles on the map with the raid that followed) massed round a locked gatehouse, and its tags stacked into one block of garble: "gl gl g gloam  gloam hexer", "g glo   icklock r r", "g  am warrior r". Each tag is drawn over the one before it, so most words are cut and the hostiles' icons fall in the middle of names. The block covers the crowd it names: the siege, the moment the alert is for, is the hardest picture to read. Checked again after T-1109 (merged at `8ab54e72`): the tags now sit clear of the feed's cards, and still pile up ("g  am warrior r", "g gloam warrior"). A Gloam raid of 16 on the larger fortress (`three-years-p2-3`, day 225) does the same with three or four tags.

- Reproduce: the play-test's `three-years-p4-1` save at the siege (the probe `test/perf/gfx_pt4_late_saves.test.ts` on `measure.yml`, `GFX_PT4=1 GFX_PT4_SEED=three-years-p4-1 GFX_PT4_PERIL=4`, file `three-years-p4-1-siege-d190-later.deepholm`), then `npm run screenshot -- <save> --screen --display graphics --window 1920x1080 --at 28,10 --z 32`.

## What to do

- Lay the tags out so none covers another: draw them nearest the view's centre first, and leave out a tag whose row and columns meet one already drawn (its raider is in a crowd that another tag already marks).
- Where several raiders of one kind stand together, one tag may name them with a count ("gloam warrior ×12"), as the map's stack count does; decide which reads better in the siege picture and write it in 24 › The alert moment.
- Keep the rules T-1109 added (no tag under the feed's cards) and the minimap and gauge rule.

## Tests

Unit: a scene of 20 raiders in a 5 × 4 block draws no two tags whose cells meet, and every tag drawn is whole (its name not cut by another). A raid whose tags never meet draws them as before.
