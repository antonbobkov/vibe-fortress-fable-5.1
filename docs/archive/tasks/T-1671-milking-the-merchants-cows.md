# T-1671 — Our farmers want to milk the merchants' cows

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The Hillfolk came with 14 cows and 3 goats in crates. At once Jobs held 17 "Milk animal" jobs, all waiting. When the caravan left, the jobs went.

## Why

`products` in `src/systems/animals/index.ts` marks milk and wool as ready for every tame animal, and `produce` in `src/systems/animals/producer.ts` makes a job for each without asking whose it is. T-1156 put that question to training only.

It is more than a joke: a bought cow has its first milk marked while it is still caged, so its job blocks too.

## How to reproduce

`su11b` in `out/t-playtest-45-saves/`; open Jobs [j] and filter "milk".

## What to do

Milk and wool are ready, and their jobs made, only for an animal of the fortress that is not in a cage (`animalOurs`).

## Done when

`su11b` has no such job after an hour, and a test holds it for milk and for wool.

## Decision

Eggs too: a caravan's hens laid in our nest boxes by the same rule. A ready product of a beast that is not ours is dropped with its job, so an older save clears itself (`su11b`: 17 jobs, none a day later).
