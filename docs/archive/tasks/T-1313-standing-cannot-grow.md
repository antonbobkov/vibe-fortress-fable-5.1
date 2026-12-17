# T-1313 — Standing with a people cannot grow: a year's trade earns +1, the yearly drift takes it back

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 4) · **Size:** S · **Needs:** owner decision on the numbers · **Status:** open

## Why

Hearthrest traded every caravan it could for four years. The reputation log (`reports/audits/2026-12-17-playtest-22/civ-reputation-log.webp`):

- Hillfolk: +1 trade (Y1 Su 10), −1 a year passed (Y2 Sp 1), +1 trade and +0.528 gift (Y2 Su 7), −1.528 a year passed (Y3 Sp 1), +0 after the Year 3 trade… back to 0 each spring.
- Mountainhome: +1 (Y2), −1 a year passed, +1 (Y4).
- Wildwood: −20 for ten logs (Y2 Au 5), then +5 a year back toward 0.

A trade gives `clamp(1, 5, floor(price / 500))`, and our trades were 100–400 ☼ of their goods, so +1. A gift of 53 ☼ of statues gave +0.53. `REP_DRIFT_PER_YEAR` is 5. With one caravan a year per people, a fortress of this size can never move off 0, so the 50+ band (larger budget, horses, yew, forest animals, Mountainhome migrants) is out of reach and trade and gifts look like they do nothing. The log does say what happened, which is good.

The display shows the raw float: "Hillfolk rep +1.528" in the Civilizations panel and "Reputation +1.528" in the trade title (`gift-reputation-float.webp`).

## What to do

Owner decides the numbers; a suggestion:

- Drift only the part of the standing not earned in the last year, or drift 1 a year instead of 5 (a grudge of −20 then fades in 20 years; maybe drift grudges faster than favors).
- A trade worth more than 100 ☼ gives at least +2, and a gift's +value/100 rounds up.
- Show reputation as a whole number everywhere (keep the fraction inside).

## Spec

- `docs/02-systems/20-trade-and-caravans.md` § Reputation effects, § The session (trade and gift reputation), tuning `REP_DRIFT_PER_YEAR`.
- `docs/04-implementation/ui-screens/panels.md` § Civilizations (whole numbers).

## Tests

- A unit test: reputation shown in the panel row and trade title is an integer string.
- A sim test with the new drift: four yearly trades of 300 ☼ leave the standing above 0.

## Decision

2026-12-17, by the orchestrator: favours drift 1 a year (`REP_DRIFT_FAVOUR_PER_YEAR`) and grudges 3 (`REP_DRIFT_GRUDGE_PER_YEAR`); a trade whose goods taken are worth over 100 ☼ (`TRADE_REPUTATION_BIG`) gives at least +2 (`TRADE_REPUTATION_BIG_DELTA`), less gives +1, `floor(value / 500)` up to +5 above that; a gift gives `ceil(value / 100)`, at most +10 a caravan; reputation is shown as a whole number (rounded) everywhere, the fraction kept inside.

## Progress

- 2026-12-17: done as decided; spec 20 § The session and § Reputation effects, `caravan-goods.md` § Reputation events, `panels.md` § Civilizations. Tests: `test/unit/trade/t1313-standing-grows.test.ts`, `test/unit/ui/t1310-trade-asked-ui.test.ts`, the trade title in `t1311-trade-session-words.test.ts`.
