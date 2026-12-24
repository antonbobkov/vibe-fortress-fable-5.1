# T-1500 — The panel of a coffin that holds a body still offers "keep for"

**Closed:** 2026-12-23, in 63d4b7048.

**Source:** review of the coffin panel, 2026-12-23 · **Severity:** minor — a key that can only refuse · **Size:** S · **Needs:** nothing · **Status:** done on `t-fix-shelter`

## Why

Reproduced in a test: a coffin with an occupant shows "Holds a body" over `[w] keep for`. Pressing it says the coffin is taken, and `AssignCoffin` refuses it (command catalog: "coffin free").

## Decision

The panel offers `[w] keep for` only while the coffin holds nobody. Keeping a coffin is for a burial to come (14 § Burial). The key itself still answers that the coffin is taken.

## Spec

14 § Burial (tomb coffins); `panels.md` § Building, Coffin.

## Tests

`test/unit/ui/t1499-cancel-take-apart.test.ts` (the panel of a coffin).
