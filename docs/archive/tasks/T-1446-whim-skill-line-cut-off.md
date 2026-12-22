# T-1446 — The Thane's whim line is cut off before its skill words, the part T-1394 added

**Closed:** 2026-12-22, in 79e8021d4.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 6) · **Severity:** minor (the line that should explain why the whim is hard is hidden) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (`deep-327-1`), Winter 18, Year 1, graphics at 1920 × 1080. The Thane wished again for "a fine table and chair in the dining hall". Units showed:

> The Thane wishes for a fine table and chair in the dining hall by the end of winter: 0 of 1 in place, not yet. Made at a carpenter's workshop, a forge (worked out at the mason's workshop) or a mason's workshop. Fine work comes half the time at»

The new sentence ("…at skill 7; your best carpenter has N.", `ui.units.whim_skill`) is cut after "at". The » and the hover show the rest, but a player reading the panel does not see the number. `WHIM_ROWS` (`src/ui/panels/units.ts`) is 8, and this whim needs 9 rows when the "worked out at the mason's workshop" clause is in the "Made at" list. The builder of T-1394 measured eight rows without that clause.

Picture: `13b-units-whim-crop` (`out/t-playtest-29-shots/`).

## What to do

- A. Put the skill sentence before "Made at …", so the part that answers "why can't we" is never the part that is cut.
- B. Shorten the "Made at" list when the whim names a quality: name only the maker the skill sentence names ("Made at a carpenter's workshop. Fine work comes half the time at skill 7; your best carpenter has 5.").
- C. `WHIM_ROWS` 9.

My suggestion is B: the list of three workshops says less than the skill sentence, and the line stays short.

## Spec

- `docs/04-implementation/ui-screens/panels.md` (§ Units: the Thane's whim line).
- `docs/03-content/personality-and-thoughts.md` (§ Whims: what the line says).

## Tests

- A UI test at 1920 × 1080 in graphics: the fine-furniture whim's line in Units, with the "worked out at" clause, shows the skill level and the best maker's skill uncut.

## Also seen in play-test 30

Play-test 30 ([report](../../../reports/audits/2026-12-22-playtest-30.md), glyph mode) found the same thing on its own and filed it; its notes, folded in here at merge:

T-1394 made an unmet whim of a quality name the skill that makes it and the fort's best maker: "Fine work comes half the time at skill {level}; your best {maker} has {best}." (`ui.units.whim_skill`, appended by `whimLine` in `src/ui/panels/units.ts`).

In the Units panel the whim is wrapped to the sidebar's width and cut at `WHIM_ROWS` (8). The sentences before it, the progress and "Made at …" with its list of workshops, fill the eight rows. So the skill sentence, the part that says why the whim fails, is cut every time.

Silentreach (`deep-102-1` (9,33)), Summer 7, Year 1, glyph mode, 1920 × 1080 (a 34-column sidebar), picture `units-whim-cut`:

```
The Thane wishes for a fine table
and chair in the dining hall by
the end of summer: 0 of 1 in
place, not yet. Made at a
carpenter's workshop, a forge
(worked out at the mason's
workshop) or a mason's workshop.
Fine work comes half the time at»
```

The two numbers (the skill level fine work needs, and the best carpenter's) are lost. On Autumn 1 the log said "The Thane wished for a fine table and chair in the dining hall, and did not get it." Play-test 28 saw the same cut in graphics mode ("Made at a carpenter's workshop, a forge (worked out at the mason's works»").

T-1427 (UI sweep 2) lists other facts cut at the sidebar's width; this line is not among them, and the cut here is the row limit, not the width. On Stonetor the Thane's whim was the same fine table and chair (Winter, Year 1, and again Summer, Year 2, after a season with none, as T-1394 decided), cut at the same word (picture `units-whim-cut`).

## Decision

(Agent, owner away, 2026-12-22.) B: a whim of a quality names, of the workshops that make its item, only those whose quality recipes the skill the line names works (`whimMaker` and `whimWhereMade(…, maker)` in `src/ui/messages.ts`): "… not yet. Made at a carpenter's workshop. Fine work comes half the time at skill 7; your best carpenter has 5." With a mason the best: "Made at a mason's workshop. … your best mason has 6." When the maker has no quality recipe for the item itself (only for its second item) the full list stays. `WHIM_ROWS` stays 8: the line is seven rows at 1920 x 1080 in both modes (a 36-column sidebar in each), with the "worked out at" clause gone with the workshops not named. A was not needed with B and would have put the reason before the place.

Spec: 24 § Panels (the units panel's Thane line), 10 § Player-facing behavior (the Thane line). Test: `test/unit/ui/t1446-whim-skill-uncut.test.ts` (the played fixture at 1920 x 1080, studying, in glyphs and graphics).

## Progress

Done on branch t-ui-minor (2026-12-22): code, spec, strings and test. Local gates green (lint, typecheck, content, strings, interface, docs; vitest test/unit/render, test/unit/ui, test/golden: 3414 passed). No CI of its own (light-testing week; the merge gate runs CI).
