# T-840 — A fire hit sets off the powder its target carries

**Closed:** 2026-12-02, in c907ae43, b42bad8a.

**Source:** [T-830's work file](T-830-powder-hazards-second-uses.md) (a decision made in the work) · **Size:** S · **Needs:** T-826 · **Status:** open

## Why

The design (Deep Powder § 2b, § 8, "The fire arrow and the keg") has a fire arrow that hits a powder crew's keg set it off. T-830 lights only the struck creature's tile, when it can burn; powder carried by a creature on stone goes off only when a fire comes within 2 tiles. Without T-826's Gloam powder crew there is no carrier to aim at, so the rule waits for it.

## What to do

- When an `ignite` effect lands on a creature (a `fire_tipped` bolt, a `blaze` blow), the powder it carries goes off by 03 § Blasting, the hazards (a keg as a cube of its kegs, a bag as a face blast, `cause` `fire`), whether or not its tile can burn.
- An arena: fire bolts at a Gloam powder crew's keg carrier on stone, 24 trials.

## Decisions made in the work

- **Done with T-826, in its branch.** When an `ignite` effect lands on a creature (25's one draw at its chance, the same draw as before), 25 emits `FireHit { id, attackerId, tile }`, whatever the struck creature's ground, and then lights the tile as before where it can burn. 13 handles it: the powder the creature carries, in its hands or a load or bag it carries, goes off on its tile through 03's one blast, its kegs and casks as one cube of their kegs (a cask `OIL_KEGS`), a bag of powder with no keg as a face blast; `cause` `fire`, `byId` 0. A merchant's sealed cask does not. Tested in `test/unit/threats/t826-powder-crew.test.ts`; the arena is T-826's `marks+fire` variant (`test/perf/t826_powder_crew_arena.test.ts`): the gate's marksdwarves with fire bolts.
