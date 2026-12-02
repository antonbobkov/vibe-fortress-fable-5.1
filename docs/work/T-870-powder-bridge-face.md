# T-870 — The Gloam powder crew packs against a raised drawbridge

**Source:** [T-826's work file](../archive/tasks/T-826-siege-breakers-powder-crew.md) (a decision made in the work) · **Size:** S · **Needs:** T-826 · **Status:** open

## Why

The Siege Breakers design (§ 2, the powder crew) lists "a raised drawbridge's span" among the faces a powder charge is packed against. T-826 took doors, built walls and fortifications, and thin rock; a raised drawbridge holds against the crew as it does against the ram, so a moat with a raised bridge is a full answer to the crew today.

## What to do

- Let the powder crew's face search (`planCharge` in `src/systems/threats/powder.ts`, through `planBreach`) take a raised drawbridge's span as a face where no door serves, standing on the bank before it; the blast's cube takes the bridge (14 removes a building on its tiles) and opens the way over the channel only if the cube reaches the far bank.
- Decide whether the blast should leave the channel crossable (it does not, if the span is gone and the channel stays open): if not, the crew's charge at a bridge only destroys the bridge, which may be the right trade-off.
- A unit test and the arena's `moat` variant with a raised bridge.
