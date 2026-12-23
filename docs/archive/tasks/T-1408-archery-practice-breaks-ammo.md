# T-1408 — Archery practice destroys a fifth of the bolts it shoots

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** decide, minor · **Size:** S · **Status:** open

## Why

16 § Training: ranged members shoot `TRAIN_SHOTS` (5) per session at the target, and "ammunition drops and is recovered by hauling; training uses the cheapest ammunition available". `AMMO_BREAK_PERMILLE` (200) is a rule of missiles in combat (§ Ranged resolution).

`src/systems/combat/training.ts` rolls `AMMO_BREAK_PERMILLE` for every practice shot and destroys the bolt on a hit (`training_break`). A marksdwarf at drill loses about one bolt a session, a squad of three about a stack of 25 in eight days. The rule has been there since T-162 (2026-10-08); no spec sentence or decision records it, and no test names it.

## What to do

Decide: practice bolts never break (the spec as written), or break at a lower rate of their own (a `TRAIN_BREAK_PERMILLE` row; suggest 50), or at the combat rate (write it into 16 § Training). Suggest the second: some wear keeps the fletcher busy without draining a fortress's stock.

## Spec

- `docs/02-systems/16-combat.md` § Training (and a tuning row if a rate is kept).

## Tests

A unit test: 200 practice shots break the chosen share (0, or about 5% / 20%).

## Decision

The file's pick: a rate of its own, `TRAIN_BREAK_PERMILLE` = 50 (a quarter of combat's `AMMO_BREAK_PERMILLE`), in 16 § Training and its tuning table. Some wear keeps a fletcher busy; a squad of three now loses about a stack of 25 in a month of drill rather than eight days.

## Progress

2026-12-22: done on branch t-rules-1222a (code, spec, one unit test); local lint, typecheck, docs, strings, interface checks and the area tests pass; CI left to the merge gate (light-testing week).
