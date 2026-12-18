# T-1352 — Decide: ten cave crawlers that can't reach the fortress stand as "!10" and "Active" for four years

**Closed:** 2026-12-17, in 718424246.

**Source:** play-test 25 (`reports/audits/2026-12-17-playtest-25.md`, finding 5) · **Size:** S · **Needs:** a decision on what `!n` and Threats' Active count · **Status:** open (decide)

## Why

In the three-year fortress, cavern one was open from Year 3. In every save from Winter, Year 3 to Spring, Year 8 (`three-years-p2-3-day336` … `day784-end`; and 7 crawlers in `three-years-p4-1-day784-end`):

- the status bar showed a red `!10`, the same as during a raid;
- Threats said "Active: 10 cave crawlers" in red, with "Caverns › 1: open · 13 monsters, none can reach the fortress".

Spec 24 counts hostiles on discovered tiles. By that rule it is correct, but it means a late fortress always shows a raid-red count. A real raid shows as "!40" beside the standing "!10", and the "!" stops meaning "look now".

## Options

1. **Count only hostiles that can reach the fortress** (the reachability Threats already has for "none can reach") in `!n` and Active. Put the rest on their cavern's line.
2. **Keep the count, change the colour**: a grey `!10` while none of them can reach, red when one can.
3. **Leave it**: a cavern's monsters are a threat in waiting, and the count says so.

My pick is 1: the cavern line already names them, and the red count then means what it means in a raid.

## Spec

- `docs/02-systems/24-ui-and-input.md` (the status bar's `!n`).
- `docs/04-implementation/ui-screens/panels.md` § Threats; `docs/02-systems/18-threats-monsters-and-raids.md` § Cavern monsters.

## Tests

- A UI test: an open cavern with monsters that can't reach the fortress shows no red `!n`, and its cavern line counts them.

## Decision

2026-12-17, by the orchestrator: hostiles with no path to the fortress do not count in the red alert badge or the Active line. They show dim on the Threats panel as "10 cave crawlers (no way in)", and turn red again the moment a path opens (a dig into their cavern).

## Progress

- A hostile in view that walks to nothing of the fortress (18's walker labels, as the Caverns line reads them) and is in no raid party is not counted: no `!n`, not in Active. The Threats panel shows them dim under Active: "10 cave crawlers (no way in)", a click goes to the first. They count again as soon as a way opens. With no dwarf standing anywhere, every hostile counts (fortress-screen.md, panels.md § Threats).
- Tests: `test/unit/ui/t1352-no-way-in.test.ts` (a sealed pocket: not counted, dim line; a stair dug down: counted). `t958-gui-status-log`'s hostile on another level now has a stair down to it.
- Screenshots: `out/t-late-fixes-shots/t1352-threats-before-graphics.png`, `t1352-threats-after-graphics.png`, `t1352-threats-after-glyphs.png` (day-728 save: "Active: none", "10 cave crawlers (no way in)", no `!10`).
