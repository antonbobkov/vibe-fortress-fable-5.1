# T-1769 — Raiders shut in: what was not tried

**Closed:** 2026-12-26.

**Source:** the hand-back of [T-1751](T-1751-raiders-locked-in-vanish-with-the-loot.md) · **Kind:** faults and tests, small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **The closing line after a yes** says "34 raiders fled with 30 goods", though 22 of them laid all down. It counts the twelve who got away before the door fell. It should name the two apart, or only those with loot.
2. **Shut in by a drawbridge, a floodgate, a hatch or a wall**: only locked doors were played. Try each once, to the offer and to one of its ends.
3. **The ram's way out** has no test of its own; trollkin and the picklock have one and were not seen in the browser.
4. **Raiders who lay on a road** no longer keep to it once shut in: no test.
5. **The days and the weakness** (`SHUT_IN_*`) are unmeasured. Ten games of a siege shut in with six and with twelve soldiers would tell whether going in is ever the right answer. In the two tries there were it cost 28 and 12 of the hall.

## What came of it (12-26, t-log-reads)

1. **Mended.** Those who go by the hall's word are counted apart (`Party.shutIn.home`): "12 raiders fled with 30 goods, 22 laid all down and went by our word." The renown of a word kept counts the same raiders, not everybody who left the map.
2. **Tried and tested**: raised bridge, floodgate and hatch, each to the offer, to a yes and to the hunger's end. A wall was tested in T-1751. No fault found.
3. **Tested**: a ram's pair at a door and at a wall. Trollkin and a picklock in the browser is struck: the work and its line are the same code and the same alert that were seen for the others.
4. **Tested**: one who lay on a road strikes whoever comes in once he is shut in.
5. **Moved** to a row of its own: it needs an arena, and is a measurement, no fault ([T-NEW](../../work/T-1771-shut-in-days-measured.md)).

## Done when

Each is tried, mended or struck from this list with a reason.
