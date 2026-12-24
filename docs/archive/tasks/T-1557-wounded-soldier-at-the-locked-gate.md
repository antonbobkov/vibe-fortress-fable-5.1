# T-1557 — A wounded soldier dies at the gate that the alert locked, and nothing says that it is outside

**Closed:** 2026-12-24.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Ambush of Spring 10, Year 2. Knud was sent out to fight, and was wounded. The Hearth alert held the gate locked, so he could not come home, and he bled to death outside it. No line said that he was shut out.

## Why

By 24 § Alerts a soldier on duty is left out of the "shut outside" warning, since it is out there on orders. That is right while it fights. It is wrong once it is wounded and is a patient trying to come home.

## What to do

A soldier that becomes a patient with no way to a bed, because a locked door parts it from home, is named by the same line: "Knud … is wounded and shut outside, at (42,46,z28): [m] [1] opens Door #1 for him." One line for each closing, as for the others. Words only: `src/ui/shut-out.ts` and the spec text of 24.

## Done when

A test with a soldier out on a station, a locked gate, and a wound has the line, once.

## Decision

- Built as written, with "for them" as in the other lines. It is said the tick the soldier becomes a patient, from the doors, hatches, bridges and floodgates that are shut then, so it is said after a load too.
- A soldier passed over at a closing is no longer marked as told: off duty and still outside, it is named at the next closing.
