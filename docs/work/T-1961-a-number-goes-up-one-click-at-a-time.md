# T-1961 — With the mouse a number goes up one click at a time

**Source:** [play-test 77](../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** medium for the mouse · **Size:** S · **Needs:** nothing; 1 and 3 picked (2027-01-01) · **Status:** open

`[+]` adds one a click. Ten at once wants `Shift`. So "keep 20 drinks" is 22 clicks, 40 are 42, charcoal ×20 is 21. In the trade each kind of goods is marked with a click of its own: 13 kinds of ours, 29 clicks. These were the most clicks of the whole game.

Ways, and they go together:

1. **Hold the button down** on `[-]` or `[+]`: it goes on by itself, faster after a second. Proposed.
2. **The wheel over a number** steps it. (Over a panel the wheel turns the list, so only on the number's own cells.)
3. **In the trade, a button "all of ours"** in our column: marks everything we have at the depot, and again to clear it. Proposed.

**Done when:** an order of 20 takes at most 5 clicks with the mouse alone, and all our goods at the depot are marked with one; unit tests.
