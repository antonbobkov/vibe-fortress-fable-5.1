# T-1743 — The material of a new order goes round and never reaches the last ones

**Closed:** 2026-12-26.

**Source:** [play-test 51](../../../reports/audits/2026-12-26-playtest-51.md), finding 3 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

[o] [n], Chair. A click on the material, or the right arrow, goes: any, bone, metal, stone, wood, black pelt, bone, metal, stone … It never reaches lanternwood, or any other wood, stone or metal by its name. The same with Table, Door and Statue. The left arrow goes the other way round and does reach them.

It also offers what cannot be: with lanternwood in the store, "Metal door" of lanternwood; and an order of black pelt then says "waiting for black pelt stone (0)".

Save `c05-au19y6`.

## Cause

`src/ui/panels/orders.ts:743-748` finds the place in the list by the option's id: `options.findIndex((option) => option.id === p.material)`. `materialOptions` (from line 1399) lists the classes first and then every material by name. The class `bone` and the material `bone` have the same id. Coming to the material `bone`, right after black pelt, the search finds the class again, and the round begins anew.

"Black pelt" (`hound_pelt`) is of class `bone` in `src/content/materials.json`, so it is offered for furniture.

## What to do

- Keep the place in the list and not the id, or give the classes ids of their own.
- Show first the materials that are in the store; offer none that the recipe cannot take.
- Look at whether a pelt should be of class bone.

## Done when

- A test goes once round the materials of a chair by the right arrow and meets every option once.
- Lanternwood can be chosen with the mouse.

## Decision

- The class lines are gone where the recipe takes one class only ("any wood" was "any material" again), and where the class has a material's own name: the workshop reads the filter `bone` as the material. So every id in the list is there once, and the round closes.
- The list is what the constrained input can be made of, not what the thing made could be: a forge offers metals, a carpenter woods. What is in the store comes first, with its units.
- The black pelt keeps its class. All trophies are of class bone, no recipe takes one, and none is offered any more.
