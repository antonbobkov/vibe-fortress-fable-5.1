# T-1628 — Every blast reads "A blast has torn open the rock.", and a keg may be carried past a fire without a warning

**Closed:** 2026-12-25, in a3a0f4056.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I ordered a blast trap for the gate. The hall's only keg was carried up the main stair, two tiles from the forge, and went off: the Thane and Baldr Grimfoot dead, the stair gone, the hall cut in two for two days. The log said "A blast has torn open the rock." Nothing told where, what had set it off, or that the stair was gone. I found out by looking for the two who had died.

Months later a powder crew's keg blew on the roof, by the heat of the still below it. The same line again; the best joke of the raid went unseen.

## Why

- The lines exist: "Powder has gone off in the heat of a fire at (…)", "The blast trap at (…) has gone off." (`announce.powder_ignited`, `announce.blast_trap`).
- `params()` in `ui/announcements.ts` (about line 554) unpacks an event's `tile` into x, y, z for caverns, veins and the revenant only. A blast's line therefore has no x, and the line at about 1102 swaps it for its placeless twin, `BLAST_UNPLACED`. The six events in that table (a charge packed, a fuse lit, a misfire, a drowned charge, spoiled powder) all share it.
- The hint about powder near fire (`ui/powder-warning.ts`) looks at stockpiles only. A trap or a charge whose keg must pass a fire says nothing when it is ordered.

## How to reproduce

`A01-start` in `out/t-playtest-43-saves/`: order a blast trap at the west gate and wait.

## What to do

1. Unpack `tile` for the events of `BLAST_UNPLACED`. A test for each, through the log and not through the string.
2. Name the carrier when there is one: "The keg that Dain Pinehammer carried has gone off in the heat of a fire at (…)".
3. When a blast trap or a charge is ordered and the way from the powder passes within two tiles of a fire, say so in the build panel: "The powder will pass the Forge. It may go off." It does not stop the order.

## Done when

The three blasts above each name their place and their cause.

## Decision

2026-12-25 (orchestrator): All three. The warning on ordering does not stop the order.

### As built

- Every line of `BLAST_UNPLACED` reads its place from the event's tile. Powder that goes off in somebody's hands names them and the powder; the name is taken as the blast goes off, since it is likely to have killed them.
- The warning of an order stands in the status row, where the build tool also says that a placement seals dwarves in, and not in the build panel. It is an alert in the log at the site. The way looked at is the cheapest walker's way from the nearest powder, so a hauler who starts elsewhere may pass a fire that was not told of.
- A burst rune says nothing: it is no powder.
