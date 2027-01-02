# T-1961 — With the mouse a number goes up one click at a time

**Closed:** 2027-01-01.

**Source:** [play-test 77](../../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** medium for the mouse · **Size:** S · **Needs:** nothing; 1 and 3 picked (2027-01-01) · **Status:** done

`[+]` adds one a click. Ten at once wants `Shift`. So "keep 20 drinks" is 22 clicks, 40 are 42, charcoal ×20 is 21. In the trade each kind of goods is marked with a click of its own: 13 kinds of ours, 29 clicks. These were the most clicks of the whole game.

Ways, and they go together:

1. **Hold the button down** on `[-]` or `[+]`: it goes on by itself, faster after a second. Proposed.
2. **The wheel over a number** steps it. (Over a panel the wheel turns the list, so only on the number's own cells.)
3. **In the trade, a button "all of ours"** in our column: marks everything we have at the depot, and again to clear it. Proposed.

**Done when:** an order of 20 takes at most 5 clicks with the mouse alone, and all our goods at the depot are marked with one; unit tests.

## Progress

Done: 1 and 3.

- **Hold `[-]` or `[+]`:** goes on by itself after 0.4 s, ten steps a second, after a second of that about thirty. Everywhere a number has these buttons.
- **`[o] all of ours`** in the trade, and again to clear. It leaves out artifacts, things with a name, food and drink the hall lacks (from Autumn on until the end of Winter), cloth for wounds, seeds its farms sow, what an order or a wish waits for, and what the visitors dislike; the line under the columns says which.
- **Measured:** an order of 20: 5 clicks, was 22. All of ours at the depot: 1 click, was one a row and more.
- **Code:** `src/ui/hold.ts`, `Game.stepHeld`, `spareAtDepot` in `src/ui/depot-offers.ts`, `TradeSessionScreen.allOurs`. **Test:** `test/unit/ui/t1961-held-button.test.ts`.
