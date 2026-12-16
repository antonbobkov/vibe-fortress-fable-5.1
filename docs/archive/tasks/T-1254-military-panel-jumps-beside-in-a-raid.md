# T-1254 — The Military panel jumps beside the map in a raid, and the map moves under the pointer

**Closed:** 2026-12-16, in e4644fe77.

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

## Decision

Both of the first two, so the map never moves while a panel stays open:

- **Military lies over the map and scrolls.** The squad's lines (rule to Stance) draw on a scratch surface and show the rows left under the squads table (`widgets/scrolled.ts`, as Threats). `PageUp` `PageDown` and the wheel scroll them; `↑` `↓` keep choosing the squad. Another squad's lines start at their top. At 1920 × 1080 a big squad's last rows (its kill orders, barracks and Stance) can sit below the fold; a page key brings them up. That is the trade-off for a map that stays put.
- **A zone's settings other than a stockpile's scroll the same way.** A hospital grows a patient line per patient in a raid; it was the other panel that could flip. It no longer stands beside the map for not scrolling.
- **Any panel keeps the place it took as it opened** while it shows the same thing (`FortressScreen.placed`). One laid over that later draws past the cap is drawn cut at the cap. If it does not scroll, it loses its last lines rather than moving beside the map. One beside the map stays beside it when its rows shrink. This covers what the audit below cannot rule out (Civilizations with a long reputation log).

## Panels checked

A probe opened every panel in the panel list, every building type and every zone type at 1920 × 1080 in graphics mode. It used three saves (the three-year day-300 fortress of 72, and the two play-test 16 saves, after the raid and spring Y4). It pressed each panel's keys and logged the layout each frame. After the change, no panel moved the map. Before it, Military opened beside the map on the raid save. Tallest rows seen (the cap is 40):

- Designate 13, Build 16 (scrolls), Calendar 6, Population 13, Overlays 15, Civilizations 25, Threats 25 (scrolls), Mood 38, Stocks 30 (scrolls), Units, Jobs, Labors, Animals, Log, Help (lists, scroll).
- Workshops up to 40 (cut, scroll).
- Zones: hospital 35 (did not scroll: could flip as patients came in; now scrolls), tomb 18, farm 15, the rest shorter.
- Look's views scroll; Orders scrolls.

Two could still change place with the old rule: the hospital (fixed by scrolling) and Civilizations (its reputation log fills "as many as fit"; choosing a civilization with a long log could flip it; now held by the keep-its-place rule).

## Progress

- Done: Military's squad lines and zone settings scroll; `FortressScreen.fitOver` keeps a panel's place; 24 § Fortress screen layout, `panels.md` § Zones and § Military and `graphical-mode.md` say so.
- Tests: `test/unit/ui/graphical/t1254-panel-keeps-its-place.test.ts` (Military at 1920 × 1080 with Hearth and six squads; Civilizations with a long log; a hospital with ten patients). Each fails without its fix.
- Expectations changed: `t1233-panel-stops-above-boxes.test.ts` (Military at 1280 × 800 now stays over the map and scrolls), `t966-gui-panels.test.ts` (Military's barracks row below the fold at 1280 × 800), `t332-panels-military-health.test.ts` (the panel one row taller, so the squad's lines fit with their Stance row).
- Screenshots: `out/t-pt16-panels-shots/military-before-*.png`, `military-after-*.png`.
- Gates: lint, typecheck, docs:check, strings:check, interface:check clean; local render/ui/golden 3094 passed; CI run 49822362934 green (e2e: 64 passed).
