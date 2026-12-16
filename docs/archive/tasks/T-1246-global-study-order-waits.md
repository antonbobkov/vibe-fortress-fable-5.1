# T-1246 — A global study order waits behind every order of a busy workshop

**Closed:** 2026-12-15, in b991e0187.

**Source:** [T-1229](T-1229-four-benches-measure.md) (the three-year fortress with studies, traced by `test/perf/t1229_study_trace.test.ts`) · **Size:** S · **Status:** open

## Why

A study ordered while no workshop of its kind stands is a global order (12 § Studies, Ordering), and a workshop walks its own orders before the global ones (12 § Operation 2). A busy host therefore never reaches it. On `three-years-p4-6` at shift 150 the wood furnace's study, ordered globally on day 1, made five of its six trials while the carpenter's was idle in the first week, then stood at 50 of 60 points to the end of the third year: the carpenter's always had an order of its own to run. Logs (65) and dwarves with smelting (6 of 12) were there all along. A player sees the study in the Orders panel, never moving, with nothing that says why.

The three-year script's player now moves such an order to the head of a built workshop of its kind (`keepStudies` in `test/scenarios/script-studies.ts`); the game does nothing of the kind.

## What to do

Decide one of these, and write it in 12 § Studies:

- a workshop of a study's kind takes a global study order before its own orders (a study is few trials and the design wants them to run); or
- the global study order moves to the first workshop of its kind that is completed, at the head of its list (as the script's player does); or
- keep the rule, and say in the Orders panel why a global study does not move ("waits behind the carpenter's orders").

## Tests

A unit test: a study ordered globally before its host stands, and a host with a standing `maintain` order of its own, finishes its study.

## Decision

The second option: a global study order goes to the head of the orders of a workshop of its kind once one stands (built, not suspended; a magma variant while powered), the first in entity order with no job, else the first. It is checked each tick, so a study ordered globally while such a workshop already stands joins its list at once. A running job of that workshop is not cancelled; the study's first trial follows it.

Why this one: a player who orders a study before its workshop stands wants it to be the workshop's first work, and that is what happens, where the player can see it (the workshop's own list) and move it down behind orders that matter more. The first option would let a global study cut in front of every workshop's orders invisibly, with no way to put it behind them short of removing it; the third leaves the player a chore the game can do. A study is a few trials, so the cost to the host's own orders is small.

The three-year script's `keepStudies` no longer moves global study orders: the game does it first.

Spec: 12 § Studies, Ordering. Test: `test/unit/workshops/t1246-global-study-turn.test.ts` (fails without the rule).

Measured with T-1247's script fix: studies-on sweep 49734784656 at `e53f5ad6`, paired with T-1229's final sweep 49706461268. Verdict pass, paired verdict pass: living 1207 → 1229 (+22, 0.6 noises), deaths 110.5 → 119.25 (+8.75, 0.67 noises), extinct 4 → 1 of 80; peril 0 unmoved (0 of 28 timelines), every seed-shift's witnesses passed. The largest mover, `three-years-p4-4` at shift 50 (61 living → extinct), is within the noise.
