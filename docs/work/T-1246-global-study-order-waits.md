# T-1246 — A global study order waits behind every order of a busy workshop

**Source:** [T-1229](../archive/tasks/T-1229-four-benches-measure.md) (the three-year fortress with studies, traced by `test/perf/t1229_study_trace.test.ts`) · **Size:** S · **Status:** open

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
