# T-1675 — One cow asked for, fourteen brought

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 5 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I asked the Hillfolk for a cow and a goat. They came with 14 cows and 3 goats in crates, 1,343 of price, of which I could use one each. I asked the Wildwood for honey and beeswax, both on "low". They brought 120 honey and 187 beeswax, 1,779 of price, against a whole shelf of crafts worth 421.

It is a very good joke the first time. It also means that little else fits in the caravan, so asking for one thing costs the choice of all others.

## Why

`REQUEST_SHARE` of the caravan's value goes to what was asked, however few the wishes (`docs/02-systems/20-trade-and-caravans.md`, Requests). The panel has a priority and no number.

## How to reproduce

`su11b` and `au16b` in `out/t-playtest-45-saves/`.

## What to do

My pick is A.

- **A. One brings one to three, and now and then somebody gets it gloriously wrong.** An animal or a single thing asked for comes one to three at a time, and goods sold in lots come as one to three lots. What is left of the share goes to the ordinary goods, so the choice stays. Once in a while, about one request in twenty, a trader misreads the order, brings it as now, and says so at the depot: "You did say fourteen?" So the joke is kept and told, and stays rare.
- **B.** A number beside each request, "about how many", kept to roughly. Exact, and one more thing to set.
- **C.** Leave it as it is.

## Done when

For A: over many caravans a request for a cow brings one to three, but for the rare misreading, which has its line; the rest of the load is as varied as without a request. A test holds both.

## Decision

2026-12-25, orchestrator: A. The joke stays, rare and told.

## As built

- "One" is a thing that does not stack (an animal, a pick, a chair); the rest comes in the list's own lots, so iron bars come as one to three lots of 5 to 10. The estimate under the chosen request says the price of one.
- The misreading is rolled once a caravan, not once a request: with eight requests it would be no rare joke. It is served last, so it costs the other requests nothing.
- Five wordings, drawn on the requests' own stream. A caravan with no request draws nothing new.
- A trader who misreads and still brings no more than three says nothing.
