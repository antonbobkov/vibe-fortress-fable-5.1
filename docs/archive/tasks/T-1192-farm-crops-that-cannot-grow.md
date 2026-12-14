# T-1192 — The farm screen marks crops that cannot grow there

**Closed:** 2026-12-14, in 2e5c24e2.

**Source:** the owner's feedback of 2026-12-14 · **Size:** S · **Needs:** an owner pick of a mock-up · **Status:** open

## Why

The owner (2026-12-14): "farm screen - highlight plants that cannot grow (too cold, etc)". The farm plot's crop list offers every crop, so a player can plant one this site's climate, season or soil will not grow and only learns when nothing comes up.

## What to do

First mock-ups (2–3 options, ASCII and graphics mode, a labelled contact sheet each), the owner picks; e.g. A: dim the crop and add the reason ("too cold here", "not in this season", "needs soil"); B: sort growable crops first, the rest under a rule with reasons; C: a mark beside the name with the reason in the hover line. The reasons come from the crop rules the simulation already uses (read-only). Then build the pick; spec 24/ui-screens for the farm panel.

## Spec

the farm plot panel's ui-screen and 08/09's crop rules.

## Mock-ups

The owner picks; nothing is built yet. Contact sheet: `out/t-owner-ui-shots/t1192-sheet.png` (a column an option, a row a display: ASCII 80 × 50, graphics at Interface size 1, graphics at 1.5 on the large-text grid; each the right part of the game's own 1280 × 800 screen, with the left part of status row 3, the hover line, under it). The whole screens are `t1192-<now|A|B|C>-<ascii|gfx1|gfx15>.png` beside it. Code on branch `t1192-mockups` (not for master): `node test/mockups/t1192/run.mjs <outDir>` opens `played-halls`' first surface farm plot (4 tiles) in Autumn of year 1 and the Spring row's crop list (the first row from now where some crops grow and some do not), the first crop that cannot grow highlighted.

**The reasons** come from the crop rules the simulation already uses, read only, first that applies: not in the season (`seasonAllows`; "not in spring", in full "grows only in summer"); too cold or too hot (`minC`/`maxC` against the plot's temperature; the mock-up reads the plot's temperature now, so only for the current season's row; the build reads each season's); "needs ash" (the `ash` tag); too late (`ripeningOutlook`: it will not ripen before winter). The plot's light already filters the list (a cave plot lists cave crops), so light needs no reason. A crop that cannot grow drops its "(no seeds)" note: its name and why are what matter.

- **A: dim, with the reason.** Every crop in its A-to-Z place; one that cannot grow is dim, a short reason after it ("hops not in spring", "wyrmtongue needs ash").
  Pros: the list does not move, so a player who knows where barley is finds it; every reason in view. Cons: dim rows mixed among the growable ones make a long list harder to scan; dim name and dim reason run together (the build would draw the reason in the bad colour).
- **B: growable first.** The crops that can grow (none, then A to Z), then a rule "Cannot grow here", then the rest, dim, each with its short reason.
  Pros: what can be sown is at the top, together, with nothing to skip; the rule says plainly why the rest are apart; reasons in view. Cons: the order changes by season row (a crop moves between the groups); one more row for the rule.
- **C: a mark, the reason on the hover line.** A red `×` after a crop that cannot grow, every crop in its place; the highlighted crop's whole reason on status row 3 ("× hops: grows only in summer").
  Pros: the most compact; the list looks as now, with the mark; the whole reason has room. Cons: the reason is far from the list (bottom-left of the screen, under the map) and shows for one crop at a time; the `×` alone does not say why.

**Recommendation: B.** It answers "what can I plant here now" without reading the reasons, and still gives each one. Build: the reason in the bad colour after the dim name; keep `Shift+A` and the late-season notes as they are; the same grouping in the Zones panel's crop list in both modes and on the large-text grid (the reasons are short enough for its 36-column panel).

## Decision (owner, 2026-12-14)

Option A: every crop in its place; a crop that cannot grow there is dim with a short reason after it ("not in spring", "needs ash", "too cold"…). Both display modes, Interface sizes 1 and 1.5; designed and checked at 1920 × 1080 (no special narrow large-text variant).

Build notes (the builder's, under the pick): the reason is drawn in the bad colour after the dim name, so the two do not run together; a crop that cannot grow stays choosable (the list is a list of choices, the reason a warning), and drops its "(no seeds)" note. Reasons, the first that applies: not in the season (`seasonAllows`, a cave crop or a plot all under skylights keeps no seasons); too cold / too hot on the current season's row only (no tile of the plot inside the crop's range now; another season's temperature is not known to the panel, so no guess); needs ash (an `ash` crop on a plot not all ash, which `SetPlotCrop` refuses); too late (`ripeningOutlook`, as the late-crop note reckons it).

## Progress

- Built: `ZoneTool.farmOptions(ctx, season)` gives each season row its own list with `farmUnfit`'s reason; the dropdown draws a `dim` option's label dim and a `detailBad` detail in the bad colour. Spec: `ui-screens/panels.md` § Zones. Test: `test/unit/ui/t1192-farm-unfit.test.ts`.

- Gates: CI run 49362035539 green (e2e: 63 passed). Before/after pictures: `out/t-owner-ui2-shots/`.
