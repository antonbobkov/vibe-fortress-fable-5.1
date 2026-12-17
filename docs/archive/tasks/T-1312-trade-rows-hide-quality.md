# T-1312 — The trade screen drops quality from row names, so two "6 andesite amulets" rows differ two to one

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

Every caravan in four years showed our crafts as twin rows with different values and no reason given:

- Mountainhome, Spring 14, Year 2: "6 andesite amulets 47" and "6 andesite amulets 23"; "12 andesite figurines 47" and "6 andesite figurines 47" (`reports/audits/2026-12-17-playtest-22/trade-twin-rows.webp`).
- Hillfolk, Summer 16, Year 3: "7 dimcap easy meals 56" and "7 dimcap easy meals 28".

The rows are split by quality (`goodsKey` in `ui/screens/trade_session.ts` keys type, material, quality, state), but `rowName` names only count, material and item. The wireframe in `trade-session.md` names it: "30 stone figurines (fine)", "40 lavish meals (superior)". The stocks list names quality ("poor basa»") but cuts it short.

Without it a player can't tell which half to sell, and can't see that quality is where a craft's value is.

## What to do

- Name the quality in trade rows on both sides as the wireframe does: "6 andesite amulets (fine)", leaving out the plain "common" if the wireframe agrees.
- In the stocks list, widen or shorten so "poor basalt" is not cut to "poor basa»" (`reports/audits/2026-12-17-playtest-22/stocks-year4.webp`).

## Spec

- `docs/04-implementation/ui-screens/trade-session.md` (already shows it).

## Tests

- A UI unit test: two stacks of one item and material at qualities 1 and 3 give two rows whose names differ by the quality word.

## Progress

- 2026-12-17: trade rows and depot rows name a quality-bearing good's tier past the plain one, as Stocks does: "5 andesite amulets (fine)"; the wireframe's "(common)" chair loses its word. The stocks "poor basa»" cut is left (the 18-cell name cap). Test: `test/unit/ui/t1311-trade-session-words.test.ts`; `t792-trade-rows-merge` now expects "(superior)".
