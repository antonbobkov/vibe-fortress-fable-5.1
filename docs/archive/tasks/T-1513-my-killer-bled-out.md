# T-1513 — A beast that bleeds to death of the hall's blows does not grant the wish "The hall kills it"

**Closed:** 2026-12-23, in 3dd992fd5.

**Source:** code review of the unquiet dead (branch `t-review-dead`) · **Severity:** minor — a lingerer stays though its killer's kind has been killed, and nothing says why · **Size:** S · **Needs:** nothing · **Status:** open

## Why

The wish `my_killer` (10 § The lingering) is granted by a `CreatureDied` of the killer's species with the cause `killed` only. A foe that falls to the wounds the hall gave it dies with the cause `bled_out`, and its `killerId` is the dwarf that struck it last (`src/systems/health/tick.ts`, `killCreature(ctx, id, 'bled_out', lastAttacker…)`). The legend and the epitaph count that death as the dwarf's kill (`src/systems/legend/index.ts` reads `killerId` and no cause), and the player has seen the hall beat the beast, but the lingerer's wish stays open. A test by hand showed it: the same warrior, the same dwarf as its killer, grants with `killed` and not with `bled_out`.

The code does what the spec says, so this is a change of the rule.

## What to do

Grant the wish on any death whose `killerId` is one of the fortress's creatures or traps, whatever the cause (`Lingerers.creatureDied`, `src/systems/dwarves/lingering.ts`: drop the test of the cause; `ofTheHall` already asks who did it). Check that no death with another cause carries a stale `killerId`: a beast struck long ago that then starves or drowns should be decided one way and written down.

## Spec

- `docs/02-systems/10-dwarves.md` § The lingering, Its wish, `my_killer`: "(`CreatureDied`, cause `killed`)" becomes the causes that count.

## Tests

- A creature of the killer's species dies `bled_out` with a fortress dwarf as its `killerId`: the wish is granted, and `LaidToRest` says `by: 'wish'` at the next sunrise.
- One that bleeds out from another beast's bite (`killerId` not the fortress's) grants nothing.
