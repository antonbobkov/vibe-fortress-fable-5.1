# T-1553 — An animal caught in a cage could never be tamed, kept or let go

**Closed:** 2026-12-24.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

Three full cages lay at their traps in Autumn, Year 3: two wolves and a gloam sapper. The build tool read "Cage: 1 cage (no cage)". Look on a full cage said "birch cage", "Flags none", and nothing of the wolf in it. The hint had promised that caged beasts can be tamed.

## Why

Tame and release stand on the panel of a built cage. Since [T-181](T-181-cage-trap-is-rearmed.md) every build takes cages with nothing in them, so that no trap is armed with a full one. The built cage was caught by the same rule: it could be placed only empty, and nothing ever fills a built cage. So no animal has been tamed from a trap by the screen since October. The tests of taming all put the creature into the built cage by hand.

## What was done

- A built cage is placed from a cage with a creature in it, never from an empty one. An item filter `occupied` says so.
- The build tool counts the full cages, "1 caged creature (2)", or says "(none caught)". Placing one no longer offers to order an empty cage. A build that waits says "waiting: 1 caged creature — a cage trap catches one".
- Look on a full cage names what it holds and says what to do with it. The hint says how.

A cage already built empty stays as it is, and can be taken down for its cage.

## Done when

`test/unit/ui/t1553-place-a-full-cage.test.ts`: a boar is caught, its cage is placed by a dwarf while an empty cage lies nearer, and it is tamed there.
