# T-1410 — At peril 4 thieves never come in pairs

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor · **Size:** S · **Status:** open

## Why

`threat-schedules.md` § Schedule by peril, Thieves, gives the peril-4 party size as "1–2". The exported row is base 1, perRenown 0, max 2, and `calculatePartySize` (`src/systems/threats/schedule.ts`) returns `min(max, round(base + renown × perRenown))`, always 1. `planParty` (`parties.ts`) makes a pair only under `twilight_pass` (`isTwilightPass ? 2 : size`). So outside a twilight pass a peril-4 thief always comes alone.

## What to do

Decide what "1–2" means and say it in the table: either a pair on a draw (50%, on 18's stream) or a pair from a renown (a `perRenown` that reaches 2). Then implement it. The twilight-pass pair stays.

## Spec

- `docs/03-content/threat-schedules.md` § Schedule by peril (Thieves); `docs/02-systems/18-threats-monsters-and-raids.md` § Schedule ("constant").

## Tests

A unit test of the peril-4 thief party size over many draws (or at the renown that makes it 2), and one at peril 3 that stays 1.

## Decision

A pair from renown, not a draw: the peril-4 thief row's `perRenown` is 10 (0.01 a point), so with base 1 and max 2 a fortress of renown 50 or more draws thieves in pairs, by the same size formula as every other kind and with no new draw on 18's stream. Below 50, and at every lower peril, a thief comes alone; the `twilight_pass` pair is unchanged. `threat-schedules.md` § Thieves and 18 § Schedule say so. (The change is the one content number in `src/content/threatSchedules.json`; no code in `src/systems/threats` was touched.)

## Progress

2026-12-22: done on branch t-rules-1222a (code, spec, one unit test); local lint, typecheck, docs, strings, interface checks and the area tests pass; CI left to the merge gate (light-testing week).
