# T-1600 — A tunnel into a cavern already seen is not told

**Closed:** 2026-12-24.

**Source:** [play-test 39](../../../reports/audits/2026-12-24-playtest-39.md), finding 5 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Spring 22 a stair passed near the first cavern: "Cavern 1 lies beside the dig at (32,42,z19): dig into it to enter." On Summer 7 a tunnel two levels higher broke through into the same cavern, into a giant cave spider's den. The log said only "A giant cave spider has appeared in cavern 1." I learned that my hall was open to it because two miners ran.

Threats [t] said, at that moment: "1: seen at (32,42,z19), **not open**. 12 monsters, **1 can reach the halls**."

## Why

`checkBreach` (`systems/terrain/api.ts`) speaks once for a cavern. When that first place is not a way in, `watchCaverns` watches the path from that one tile. A way in dug anywhere else fires neither `CavernBreached` nor `CavernOpened`, until a walker can also get from the first tile.

## How to reproduce

Load `A05-spider` in `out/t-playtest-39-saves/` (Summer 7, hour 9) and open Threats.

## What to do

- A dug tile that a walker can cross into a cavern that is seen and not open emits `CavernOpened` there: "Cavern 1 is open at (20,42,z21). What lives there can walk in."
- Threats says open, and where, whenever something in the cavern can reach the halls.

## Done when

The save's tunnel, dug again, says that the cavern is open, and a test digs a second way in.

## Decision

As written. Each dig, and each blast, that joins the fortress's floors to a cavern that is seen and not open says `CavernOpened` once, at the first such tile, and a cavern told open is not told again: widening the way is no news. A way walled up again is not told, as it was not for the first way in. Threats says "1: open near (19,43,z21)" of a cavern whose monsters can reach the halls, told or not, so a fortress saved before this reads right too. `A04`, its tunnel dug again, says it at (20,42,z21); test `test/unit/terrain/t1600-second-way-in.test.ts`.
