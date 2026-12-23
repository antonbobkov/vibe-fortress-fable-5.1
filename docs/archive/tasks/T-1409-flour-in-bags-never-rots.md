# T-1409 — Flour in a bag never rots; the spec stops rot in bags for raw plants and seeds only

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** decide, minor · **Size:** S · **Status:** open

## Why

13 § Rot: rot speed is `0` "for raw plants and seeds in bags (they are dry goods …)"; any other good in a container on a stockpile rots at `ROT_CONTAINER_PERCENT` (25%), and at full speed elsewhere. The code (`src/systems/items/rot.ts`, `speed`) stops rot for a bag holding any `food/plant/*`: `container?.classId === 'bag' && category.startsWith('food/plant/')`. That includes `flour` (`food/plant/processed`, `rotDays` 60), and every mill puts flour in a bag. So flour keeps forever, at the mill and in stockpiles; by the spec it would rot in 240 days on a stockpile and 60 off one. Meanwhile `plant_food` wants a barrel, so the spec's own case, raw plants in a bag, almost never happens.

No test puts flour in a bag; nothing pins speed 0 in a bag.

## What to do

Decide: flour is a dry good too (change 13's sentence to "raw plants, flour and seeds in bags") or it rots like other food (the code tests `food/plant/raw`). Suggest the first: it matches what the code does and flour is the classic dry good; the spec then says it.

## Spec

- `docs/02-systems/13-items-and-storage.md` § Rot.

## Tests

A unit test of rot speed in a bag on a stockpile: a seed and a raw plant 0, flour by the decision, a meal 25%.

## Decision

The file's pick: flour is a dry good. The code already stops rot for any `food/plant/*` good in a bag (raw plants and flour, the only `food/plant/processed` row); 13 § Rot now says "raw plants, flour and seeds in bags". No behaviour change.

## Progress

2026-12-22: done on branch t-rules-1222a (code, spec, one unit test); local lint, typecheck, docs, strings, interface checks and the area tests pass; CI left to the merge gate (light-testing week).
