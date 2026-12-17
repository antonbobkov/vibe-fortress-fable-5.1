# T-1310 — A caravan left untraded twice, with no word that it was going

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

Twice in four years at Hearthrest a caravan came, stood its five days at the depot and left without a trade, and the game said nothing until "The Wildwood caravan has departed."

- Autumn 9, Year 1: I moved 33 crafts to the depot when the Wildwood arrived and pressed [t] in the depot panel at once. The status row said "The Wildwood caravan has not reached the depot yet." (`reports/audits/2026-12-17-playtest-22/trade-before-depot.webp`) and the press was forgotten. The caravan left on Autumn 14; "11 goods taken back from Trade depot #1."
- Autumn 16, Year 3: the same. The arrival alert and the "is at Trade depot" note came the same hour; my [t] came a moment before the note, the status row line went by while the game ran, and the caravan left on Autumn 21.

A player reads "[t] trade" as "trade when they are ready". 20 § The session requires the caravan at the depot for `TradeOpen`, and `TradeMissed` fires only while a `trade` job waits, so a refused press leaves no job, no waiting line in the depot panel and no "leaving without trading" alert. The stay is `CARAVAN_STAY_DAYS` = 5, about a minute at 4×.

## What to do

- A [t] before the caravan is at the depot is remembered: the depot panel says "Trade asked for: Thurid goes when the Wildwood reach the depot", and the `trade` job is made on `CaravanAtDepot`. Esc or [t] again cancels it.
- A caravan at the depot with no trade asked for and no session yet: one alert a day before it packs, "The Wildwood caravan leaves tomorrow: [c] [t] to trade." (the same alert as `TradeMissed`, a day earlier, also when no job waits).

## Spec

- `docs/02-systems/20-trade-and-caravans.md` § The session (a remembered trade request) and § Announcements (the day-before alert).
- `docs/04-implementation/ui-screens/panels.md` § Depot (the waiting line).

## Tests

- A unit test: [t] while the caravan walks to the depot; on `CaravanAtDepot` a `trade` job exists for the Broker.
- A unit test: a caravan at the depot with no trade: the leaving alert comes one day before `CaravanDeparted`.

## Progress

- 2026-12-17: `TradeOpen` while the caravan walks to (or unloads at) its depot is remembered (`tradeAsked`, saved) and its job made on `CaravanAtDepot`; `[t]` again (`TradeCancel` with no session) forgets it. The depot's line and the notice say "Trade asked for: Thurid Ironhand, the Broker, goes when the Wildwood reach the depot. [t] again forgets it." A caravan nothing was traded with, with no session and no trade job, raises `CaravanLeaving` (alert "The Wildwood caravan leaves tomorrow: [c] [t] to trade.") `CARAVAN_LEAVING_WARN_DAYS` (1) before its stay ends, once. Esc does not cancel (the depot panel's Esc closes the panel); `[t]` again does. Tests: `test/unit/trade/t1310-trade-asked.test.ts`, `test/unit/ui/t1310-trade-asked-ui.test.ts`.
