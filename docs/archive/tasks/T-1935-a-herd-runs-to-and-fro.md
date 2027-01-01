# T-1935 — "The aurochs are running, west to east", 29 times in half a day

**Closed:** 2027-01-01.

**Source:** [play-test 74](../../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** noise in the log · **Severity:** low · **Size:** S · **Status:** done

## What happened

Two hunters chased a herd of aurochs to and fro on the last day of Year 1. The log wrote "The aurochs are running, west to east." and "…, east to west." by turns, ×9, ×7 and ×11, 29 lines in half a day; nine more came in the spring of Year 2. Each is an alert, and each turn starts a new line, so the strip showed nothing else, and a line that mattered would have been pushed out.

## Proposal

A herd's run is told once until the herd has stood still for a day, whichever way it turns. While a hunt of the hall is on that species it is not told at all: the hunters are the reason.

## Done when

A test has a herd turn three times within a day and finds one line; a herd that runs again two days later is told again.

## What was done (1 January 2027)

A herd's run is told once, until none of the species has run for a day, and not at all while a dwarf is at a hunt of that species. A herd that makes a ring is told of as before. Tests: `test/unit/animals/t1935-a-run-told-once.test.ts`, both fail without the change.
