# T-1769 — Raiders shut in: what was not tried

**Source:** the hand-back of [T-1751](../archive/tasks/T-1751-raiders-locked-in-vanish-with-the-loot.md) · **Kind:** faults and tests, small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **The closing line after a yes** says "34 raiders fled with 30 goods", though 22 of them laid all down. It counts the twelve who got away before the door fell. It should name the two apart, or only those with loot.
2. **Shut in by a drawbridge, a floodgate, a hatch or a wall**: only locked doors were played. Try each once, to the offer and to one of its ends.
3. **The ram's way out** has no test of its own; trollkin and the picklock have one and were not seen in the browser.
4. **Raiders who lay on a road** no longer keep to it once shut in: no test.
5. **The days and the weakness** (`SHUT_IN_*`) are unmeasured. Ten games of a siege shut in with six and with twelve soldiers would tell whether going in is ever the right answer. In the two tries there were it cost 28 and 12 of the hall.

## Done when

Each is tried, mended or struck from this list with a reason.
