# T-1368 — Decide: should the sea be salt?

**Closed:** 2026-12-18, in e2fd46e94.

**Source:** T-1362 (the sea along a coast) · **Size:** M · **Needs:** a decision · **Status:** open (decide)

## Why

The sea a coastal or island site now has along its ocean sides (03 stage 2c) is plain water: dwarves drink it as they drink a river, and the site summary counts it as surface water, so a coast lacks no water. The play-tester's pick in T-1362 was salt water that is not drinkable without a still. That needs a new fluid kind (04), a drink rule (10) and a still (12), and it changes which sites lack water.

It is logged as a kept trade-off in `docs/fun-features.md` ("Drinking the sea").

## Options

1. **Keep it drinkable** (brackish): as now.
2. **Salt water**: a `salt` flag on the sea's water, which 10 does not drink; a coast then lacks water unless it has a river, a lake or springs, and a still (12) boils salt water into drink and salt.
3. **Salt, but drinkable in need**: a thirsty dwarf drinks the sea with a bad thought.

## Spec

- `docs/02-systems/03-terrain-and-mining.md` stage 2c; `04-fluids.md`; `10-dwarves.md` (drink); `02-embark-and-loadout.md` § Site summary.

## Decision

2026-12-18, by the orchestrator: keep the sea drinkable. An islet has no other sure water, and the fortress-wide drink rules (thirst, brewing) already give a coast enough to manage; salt water would make every island a thirst trap on day one. It stays a kept trade-off in docs/fun-features.md ("Drinking the sea"). No change; closed at the merge.
