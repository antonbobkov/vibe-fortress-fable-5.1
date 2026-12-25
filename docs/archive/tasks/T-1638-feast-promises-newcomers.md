# T-1638 — A great feast promises newcomers, and the hall's wealth quietly shuts them out

**Closed:** 2026-12-25, in 0cb67479e.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The feast's page says "One to remember keeps spirits up till spring, and brings more newcomers then." We held one to remember. On Spring 1: "No immigrants this season: the hall is not yet wealthy enough (3,626 of 4,000)." Nothing had warned me. On Winter 3 the wealth had stood at 4,682; I do not know what took it below the mark.

The season before, a hint in the same hour as "no one set out this time" sent me after the wrong thing: "Immigrants come … when hall spirit is 55 or more." It was 56.

## Why

`src/systems/immigration/index.ts` checks the wealth first (2,000 for each wave so far) and reads `feastWord` only after that. The hint follows any `ImmigrationSkipped`, bad luck included (`src/ui/hints.ts`).

## How to reproduce

`wi14-feast` and `sp1-year2`, and `wi1` for the hint, in `out/t-playtest-42-saves/`.

## What to do

1. **To decide.** My pick: word of a great feast lifts the wealth asked in that spring, so the promise holds. Otherwise the page says what else it takes: "if the hall is worth 4,000 ☼ by then (3,626 now)".
2. A line in late winter when the hall has fallen below the mark that it stood above.
3. The hint comes only when the spirit was the reason.

## Done when

The promise is true or its condition is on the page, with a test for the hint.

## Decision

2026-12-25 (orchestrator): The pick: word of a great feast lifts the wealth asked in that spring, so the promise is true. Items 2 and 3 as written.
