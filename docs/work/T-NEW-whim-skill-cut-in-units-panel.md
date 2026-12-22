# T-NEW — The Thane's whim line is cut before T-1394's skill sentence in the Units panel

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 4); follows T-1394 · **Severity:** minor (the new advice never shows where the whim is read) · **Size:** S · **Status:** open

## Why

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

## What to do

Options:

- **A. Put the skill sentence before "Made at …".** It is the reason the whim fails; where it is made matters less. Pro: one reorder; fits in 8 rows at 34 columns. Con: none seen.
- **B. Shorten "Made at …"** to the workshop the fort has ("Made at the carpenter's workshop."), dropping the ones not built or not worked out. Pro: shorter for every whim. Con: loses the alternatives.
- **C. Raise `WHIM_ROWS`** to 10. Con: pushes the dwarf list down.

My pick: **A plus B**.

## Spec

- `docs/02-systems/10-dwarves.md` (§ The Thane's whim) and `docs/04-implementation/ui-screens/panels.md` (§ Units: the Thane line).

## Tests

- A UI test: a fine-table whim unmet, a carpenter at skill 3, the sidebar at 34 columns: the Units panel's whim rows include "your best carpenter has 3" and no row ends in "»".
