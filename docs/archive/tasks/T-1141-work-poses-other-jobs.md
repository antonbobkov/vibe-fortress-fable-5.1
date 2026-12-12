# T-1141 — Work poses for the jobs that swing no pick or axe

**Closed:** 2026-12-12, in caeffeb4.

**Source:** T-NEW dig swing (`T-1138-dig-swing-animation.md`): only jobs whose tool is a pick or an axe play `work` · **Size:** M · **Needs:** — · **Status:** open

## Why

A dwarf smoothing or engraving a wall, building a construction, or working at a workshop still stands idle at its work in graphics mode. The swing of `work` reads as digging and felling; these want their own motion.

## What to do

Pose in code a short loop for each, on the adult dwarf's layers and its gear like `work` (a mason's chisel taps for smoothing and engraving, a hammer for building, a generic bench motion for a workshop job), chosen by the job's labor or skill from the content (not by job id), facing the worked tile or the workshop's work tile; dust for the chisel; Reduced motion holds the first frame. Mind the atlas budget (`performance-budget.md`: drawn in 1.5 s): each new animation adds frames to every adult dwarf layer and every gear layer (about 56 sprites by two facings).

Overlap: [T-1129](T-1129-gfx-work-and-sit-poses.md) (play-test 6) covers the same missing work poses plus sitting and wading; do the two together.

## Decisions

In [T-1129](T-1129-gfx-work-and-sit-poses.md) § Decisions: the tap (hammer for `building` and `mechanics`, mallet and chisel for `masonry` and `engraving`, with dust), the craft at any `workshop` work tile, the tend (and the fisher's rod), chosen from the job type's row. Atlas: the four new animations add 8 frames per facing to every adult dwarf layer and gear layer, and the three tools 6 sprites' worth; the build budget is measured on GitHub (`measure.yml`, suite graphics).
