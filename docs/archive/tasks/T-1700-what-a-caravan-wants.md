# T-1700 — A caravan comes unannounced and finds nothing to buy

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The first caravan of each hall was lost to me, for want of three words.

- Nobody says that one is coming. The Civilizations panel has it ("summer"), but nothing leads there before the day, and the Calendar shows nothing that is to come: no caravan, no winter, no feast.
- There was no depot in the first hall. The tutorial and the Start page do not name one.
- In the second I had one, and the trade page's right side was empty: "Mark goods to trade: theirs on the left, ours on the right." It does not say that goods must first be sent there, nor how (`[d]`, then `[m]`).
- What sells? Nothing says it. I tried figurines and it worked; later I sent wooden chairs to the Wildwood, who "dislike wood".
- The four titles (Thane, Warden, Broker, Chief medic) stand in a list without a word on what each does or who here is good at it.

## What to do

- Ten days before the first caravan, one hint: "The Hillfolk's caravan comes in summer, about 10 days from now. Build a trade depot [b] and send it what you can spare: stone crafts sell, and they pay well for …"
- An empty right side says: "Nothing of ours is at the depot. [m] sends goods there; they stay two days more."
- The Calendar lists what is known to come: caravans, the season's end, the feast, what grows ripe.
- Each title has one line, and the best dwarf for it first: "Broker: trades at the depot. Best at Trading: Magnar (0)."

## How to reproduce

`b3-su18` in `out/t-playtest-48-saves/`: `[c]` `[t]`.

## Done when

A newcomer who does what the hint says has goods on the right side when the first caravan stands at the depot.

## Decision

- The hint comes on day 26 of spring and says "in a week or two": the caravan keeps to days 5 to 18 of summer, and the day drawn is told nowhere. It takes the place of the hint of day 14 of summer, which came after most caravans had.
- What a people pays well for stands in its page of Civilizations, not in the hint: metal, salt and glass are nothing a hall has in its first summer.
- `[m]` works in the trade page itself, and hides it while the goods are carried.
- "Nobody knows Trading yet." where the file had "Magnar (0)": with everybody at 0 the first name is no advice.
