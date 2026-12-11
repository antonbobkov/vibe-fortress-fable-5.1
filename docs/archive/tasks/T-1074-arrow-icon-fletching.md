# T-1074 — The arrow's and the bolt's icons read as a club

**Closed:** 2026-12-10, in e1c4b100.

**Source:** T-1073 (the spent shots on the ground) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1073 gave a spent arrow or bolt on the ground its own thin picture (`strewn`) and left `idle`, the picture the interface shows as the item's icon (embark supplies, stocks, trade), as it was. That picture's fletching is drawn in the material's greys, so in oak it is a brown lump at the tail of a brown shaft: at a glance the arrow reads as a club and the bolt as a short stick.

## What to do

- Draw `idle` of `item:arrow` and `item:bolt` with the fletching (and the head) in their own colours, as `strewn` draws them (an accent layer: pale vanes, a steel head), keeping the bold shaft and outline of an icon.

## Tests

Unit: the idle frame of each has an accent layer with pale fletching pixels at its tail. The graphics goldens that show the icons (`iso/gui-embark-supplies`) re-recorded and named.
