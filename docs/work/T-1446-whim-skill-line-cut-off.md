# T-1446 — The Thane's whim line is cut off before its skill words, the part T-1394 added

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
