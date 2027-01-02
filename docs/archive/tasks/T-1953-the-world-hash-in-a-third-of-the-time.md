# T-1953 — The world hash in a third of the time

**Closed:** 2027-01-01.

**Source:** [the faster checks](../../../reports/audits/2027-01-01-faster-checks.md) · **Kind:** speed of the tests · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

`worldHash` takes about 26 ms, and 21 of them go into `StateHasher.array` (`src/core/serialize.ts`), which takes the map's six grids tile by tile. Only the tests call it. The tests that asked for it every tick now compare the grids byte by byte (`test/same-world.ts`); the others still pay it.

## What to do

Keep the hash's running state in local variables while the loop runs over one array, in place of fields of the object, with a loop for each kind of array. A trial of this gave the same digest in about 7 ms.

## Done when

- Every golden hash is unchanged.
- `hash()` on the flat map takes a third of the time, by a measurement before and after.

## Done

Bytes, signed bytes, 16-bit words and strings each have a loop with the running state in local variables. `hash()` on the flat map takes 10.3 ms and took 24.4 (medians of 200 on the owner's computer, in two runs each): 42%, not quite the third. The grids themselves take 4 ms in place of about 20. What is left is mostly the systems' own `serialize()` and its JSON, which the hash has to read. An old hall of six years: 34 ms and 55. Every digest compared is the same; `test/unit/t1953-the-hash-in-loops.test.ts` holds each loop to the word-by-word one.
