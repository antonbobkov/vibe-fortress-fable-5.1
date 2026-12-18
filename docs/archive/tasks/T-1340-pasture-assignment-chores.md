# T-1340 — Every newborn needs a pasture by hand, and [p] re-sorts the list under the cursor

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 6) · **Size:** S · **Needs:** — · **Status:** open

## Why

Keeping a herd on pastures took the most clicks of the whole food economy.

- **Young are born "Tame, unassigned"** (08 § Breeding). A kid or lamb doesn't join its mother's pasture. It grazes about the wagon and starves there in winter. Every birth (about six over three years) meant opening Animals, finding the "-" rows and pressing `[p]`.
- **`[p]` cycles** none → #1 → #2 → #3 → #4. After each press the list regroups ("goat x2 #4", "goat - "), and the highlight moves to whatever row now sits there. Moving a goat from #2 to #4 took three presses, and each press could land on another animal. Moving 11 grazers to a new pasture took 24 presses and two passes, because some animals were cycled past #4.
- **There is no "move this pasture's animals to…"** and no way to assign from the pasture's own panel. The pasture panel says "Add animals: Animals [n], [p]."

## What to do

- **Young follow their mother:** a newborn takes its mother's pasture. If she has none, it stays unassigned.
- **Stable selection:** after `[p]`, the highlight stays on the animal just changed, wherever its row moves.
- **`[p]` opens a short list** of pastures with their spare capacity ("#4 · feeds 9, has 6"), as the crop picker does, instead of cycling.
- **The pasture panel gets `[m] move all here from…`**, choosing another pasture or "unassigned".

## Spec

- `docs/02-systems/08-animals-and-domestication.md` § Breeding (young), § Pastures (assignment).
- `docs/04-implementation/ui-screens/panels.md` § Animals and § the pasture panel.

## Tests

- A unit test: a lamb born to a ewe on pasture #2 is assigned to #2.
- A UI test: after `[p]` on a grouped row, the selection is the same animal.

## Done

- Young are born on their mother's pasture.
- After `[p]` the highlight stays on the animals just moved, wherever the list sorts them, until the player chooses another row.
- The list instead of cycling, and `[m]` "move all here", are left: `docs/work/T-1345-pasture-picker-and-move-all.md`.
