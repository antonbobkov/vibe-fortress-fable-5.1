# T-1554 — Lines that misled in play-test 36

**Closed:** 2026-12-24.

**Source:** play-test 36 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

1. A dig planned inside the hill read "No path: … build a floor or a ramp beside it"; what stood in the way was undug rock.
2. A farm plot counted a crop as ripe as soon as its last stage began, days before anyone could harvest it.
3. The Threats panel said "Raids from Autumn, Y2" and nothing of the Hillfolk bandits, who came on Autumn 5 of Year 1.
4. A caravan packing its goods still read as on its way to the depot.
5. A dwarf at a study's trial read "Craft (recipe)" in the Units list.
6. An order for a forge that nobody had worked out said to build one; "order at a carpenter's workshop" sent the player for a chest that the workshop could not make before the Fittings study.
7. Steel waited "for stone (0)" with 200 stones in stock: it takes flux stone alone.
8. "No one has mining enabled" came after the last dwarf of a fallen hall had died.
9. The hint of shots into the halls came for a dwarf shot in the open field.

## Decision

Each line says what is so. The spec text is in `panels.md` (Jobs, Zones, Threats), 10 (activity words), 11 and 19 (the two hints), 12 (Studies, Operation) and 20 (the session). Nothing in the world changes.

## Tests

`test/unit/ui/t1554-panel-lines-36.test.ts`, one case for each line.
