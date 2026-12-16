# T-1242 — Embark skill rows re-sort under the pointer between two clicks on `+`

**Closed:** 2026-12-15, in c840beb5e.

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

To make Gunnar Shalecloak bring the craftsdwarf's workshop, I raised his Crafting to 5 with the mouse on the embark screen. His skill list is sorted by level. Crafting started as the second row, below Medicine 4, so I clicked that row's `+` again and again:

1. Crafting went from 3 to 4. Crafting and Medicine were now both 4, and the rows changed places: Crafting first, Medicine second (`reports/audits/2026-12-15-playtest-14/embark-tie-a.webp`).
2. The next click, on the same spot, raised Medicine to 5, and Medicine moved to the top (`embark-tie-b.webp`). The last point was spent on the wrong skill.

The workshop column ("at 5: the craftsdwarf's workshop") moves with its row too. I had to take the point back and find Crafting again. Players will raise a skill by clicking `+` several times, and now that a skill at 5 brings a workshop, they will do it to exactly the skill they want.

## What to do

- While the pointer is over the skill list (or while a skill row has the keyboard focus), do not re-sort it. Re-sort when the pointer leaves the list, when the dwarf changes, or when the screen is drawn again after a key that is not `+` or `-`.
- Or keep the rows in a fixed order (by skill, as the Untrained list is) and show the level as now.
- The keyboard cursor should stay on the skill it was on, not on the row index.

## Spec

`docs/04-implementation/ui-screens/embark.md` § the party's skills: say when the list is sorted, and that a click on `+` or `-` never moves the row under the pointer.

## Tests

A UI test on the embark screen: a dwarf with Medicine 4 and Crafting 3, the `+` of the Crafting row clicked twice at the same screen position. Crafting is 5 and Medicine is still 4.

## Decision

- Option one: a click on a skill's `[-]` or `[+]` holds the list in its order while the pointer stays over it. The clicked row stays under the pointer when its level passes another's, and when it reaches 0 or 1 (crossing the "Untrained" rule). The list sorts again when the pointer leaves it, at any key, or when the dwarf or the find changes; the cursor stays on its skill through each of those.
- Kept the level sort: it is what makes the trained skills easy to read (T-1189). A fixed order would also need the 0 to 1 move fixed.
- Spec: `ui-screens/embark.md`, the skill list paragraph.
