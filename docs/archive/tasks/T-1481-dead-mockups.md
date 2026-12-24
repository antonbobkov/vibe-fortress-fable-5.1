# T-1481 — Unquiet dead: mock-ups of its ten look items, in both modes

**Closed:** 2026-12-24.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#look) · **Size:** M · **Needs:** — · **Status:** open

## What to do

- Static pictures of the ten items of the design's section 9, both modes, 1920 × 1080, from mock-up code on its own branch (not for master).
- One page under `reports/designs/` with, for each item, the provisional look the build uses and one or two alternatives, pros and cons, and a pick.
- The build does not wait for it: every part is built with the provisional look, kept in content rows and sprite tables so that a pick changes data only.

The decisions that bind every part are in [T-1480](T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- The page is on master and the owner has been asked for the picks.

## Mock-ups

The page: [the unquiet dead, ten look items](../../../reports/designs/2026-12-23-the-unquiet-dead-mockups.html). For the owner to pick; what follows is my pick for each, and what changes from the provisional look.

| # | Item | Pick | Change |
|---|------|------|--------|
| 1 | Lingerer | B: ice blue, alternating as designed | `lingerer_pale` `#A8C0C8` → `#6CE2F0`; graphics opacity 0.6, no ground shadow |
| 2 | Named dead | C: `☻`, brighter; own sprite | new `undead_named` `#D0E060` (revenant); `hostile_bright` (risen dwarf) |
| 3 | Four Z | B: one letter, colours set apart; an outline each | `mere_teal` → `#30C0E8`, `wight_pale` → `#F0F8C0` |
| 4 | Bone-caller | B: bone `G` on dark red; pale robe, horned skull | new `caller_ground` `#7A0C0C`, one line in the compositor |
| 5 | Barrow | a green mound with its stone, seen from the ground level | a drawing rule in each renderer; `barrow:mound`, `barrow:mound-stone` |
| 6 | Mere | black water, an even haze, fog banks | new `mere_water` `#2C5C64`, `mere_deep` `#08161A`; `░` on one cell in five |
| 7 | Tomb panel | B: worth first, list last, newest first | row order |
| 8 | Look | as designed | none |
| 9 | Threats | B: each row under what it belongs to | row order |
| 10 | Units, `c_barrow` | the lingering last; the shorter dialog | the dialog's text |

The sprites are the first two commits of `t-dead-mockups-code` (also `sprites.diff` beside the page) and apply to master without the mock-up code. The scenes are on the same branch under `test/mockups/T-1481/`, not for master.

## Decision

**Owner, 2026-12-24:** the risen dwarf in graphics is C, a corpse's pallor with red eyes (T-1575 builds it). The four kinds of dead, the bone-caller and the mist in graphics are as built. The rest was not answered and stays as built.
