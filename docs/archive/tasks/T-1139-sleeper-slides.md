# T-1139 — A dwarf going to bed is drawn lying down and slides there

**Closed:** 2026-12-12, in bc42cabc.

**Source:** the owner's play-test of the live game in graphics mode, 2026-12-12 ("Did I see a sleeping dwarf slide around while lying down?") · **Size:** S · **Needs:** — · **Status:** open

## Why

10 gives a dwarf the `sleep` activity the moment it sets out for bed (`activities.start`: `behavior: 'need'`, `activity: 'sleep'`), and rest falls from then (10 § Needs: "from setting off for bed"). The scene read that activity as asleep, and the creatures layer's asleep animation wins over the walk, so the graphical map drew the dwarf lying face up with its `z` all the way to its bed, slid tile to tile by the step tween. Found by a unit test that walks a tired dwarf ten tiles to a bed: the scene said asleep on every tick of the walk. A fallen creature moved a tile (17's `carry_patient` sets a patient down on its bed) slid there lying too.

Not sleepwalking worth keeping: it is the scene reading the errand as the sleep.

## What to do

- The scene's `asleep`: on the sleep errand, on the tile it sleeps on (the brain's target), with no path. The step colour stays `asleep` from setting out (glyph mode unchanged).
- The last step onto the bed slides in walking; then it lies down.
- A creature lying fallen does not slide.

## Decisions

- The rule is the scene's (23 § Graphical mode › Creatures), so the iso renderer and any later reader agree; the simulation is unchanged.
- 16's to-hit bonus against a defender asleep (`isAsleep`: the activity alone) also counts a dwarf walking to bed; that is a simulation rule and a follow-up (`T-1140-asleep-on-the-way-to-bed.md`).

## Tests

`test/unit/render/iso/t-new-sleeper-walks.test.ts`: the scene's asleep is false on every tick of the walk and true on the bed; the walker is drawn standing every frame, walking as its last step slides onto the bed, then lying; a fallen dwarf moved a tile is drawn on its new tile at once.
