# T-1254 — The Military panel jumps beside the map in a raid, and the map moves under the pointer

**Source:** play-test 16 (`reports/audits/2026-12-16-playtest-16.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open (decide)

## Why

In graphics mode a panel short enough is laid over the map. A taller panel that does not scroll stands beside it, and "the panel changes between the two as its rows change" (24 § Fortress screen layout). Military is about as tall as the line, so it changes back and forth while it is used, and it is used most in a raid.

In the spring raid at Silverstair (Spring 1, Year 4; a gloam captain and 18 raiders), Military was laid over the map with Bolts selected (`reports/audits/2026-12-16-playtest-16/military-flips.webp`, left). I pressed `Shift+K`, clicked the captain, then selected Shields and pressed `v` (Active). Shields' entry has a "Now: 2 fighting · 1 asleep" line and a sword warning, and the alert line grew to four rows. The panel moved beside the map. The map view narrowed and recentred: the captain moved about 290 px left (from x 960 to x 672), and the camera bar, the gauge and the minimap moved left with it (right). The next kill click had to find him again.

The same happened in the winter raid: Military with the alert at Calm was laid over (three alert rows). `3` (Hearth) made the alert text four rows and added a "Now:" line, and the panel jumped beside the map.

T-1241 chose "lay over and scroll" for panels with lists that scroll, so the map does not move as a panel opens. Military's squad list is short and does not scroll, so it falls under the other rule.

## What to do

Decide one of:

- **Lay Military over the map always.** Let the squad detail scroll when it runs short of rows (as a workshop's lists do), so Military never stands beside the map.
- **Measure once.** Measure Military when it opens and keep its place while it stays open, whatever its rows do. That is what a panel does while it "shows the same thing" (24 § Fortress screen layout); count a change of squad or alert as the same thing for Military.
- **Leave it.** The rule is the spec's, and the jump is the price of a wide map the rest of the time.

The first fits T-1241. The second is the smaller change.

## Spec

- `docs/02-systems/24-ui-and-input.md` § Fortress screen layout (the paragraph on panels laid over the map or beside it).
- `docs/04-implementation/ui-screens/panels.md` § Military (m), if its detail learns to scroll.

## Tests

- A graphics-mode UI test at 1920 × 1080: Military open, laid over the map; select another squad whose entry is longer, and press `3`. The map view's width and the camera bar's place do not change.
