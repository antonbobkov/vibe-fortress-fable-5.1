# T-NEW — A framed centre can leave its tile under a sidebar opened after it

**Source:** T-1082 (`centerOn` frames the map in graphics mode), found while re-recording the `gui-alert` picture golden · **Size:** S · **Needs:** — · **Status:** open

## Why

Since T-1082 `centerOn` in graphics mode moves the centre toward the map's middle until the map fills the view, keeping the tile only inside the middle half of the view's pixels. With the sidebar shut a tile near the map's east corner can end up at three quarters of the view's width (960 px of 1280). When a panel then opens, the picture keeps its place against the map view's top left (23 § Graphical mode › Camera) and the map view is 704 px wide, so the tile is under the sidebar. With an exact centre (640 px) it stayed in view. The `gui-alert` golden met it: the raiders at the east corner, centred, then the Threats panel opened, showed no name tags until the golden opened the panel first.

- Reproduce: `node scripts/screenshot.mjs test/fixtures/played-fortress.deepholm --screen --display graphics --at 95,0 --keys t` (the east corner of the played fixture, where the golden's raid arrives): the view is framed with the sidebar shut, then the Threats panel opens over the corner.

## What to do

- Either frame within the part of the view a sidebar would leave (keep the tile left of `mapCols(open) × cell` less a margin), or, when the sidebar opens over a view that a `centerOn` placed and nothing has moved since, keep that tile in view (as the glyph view keeps its place when the sidebar opens again).

## Tests

Unit: centre on a tile at the east corner with the sidebar shut, open a panel: the tile's diamond is inside the narrowed map view.
