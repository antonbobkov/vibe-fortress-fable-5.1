# T-1333 — One offer of many wooden goods costs the Wildwood's standing for good

**Closed:** 2026-12-18, in a91fc1467.

**Source:** T-1314's economy probe (`test/perf/t1314_economy_probe.test.ts`) · **Size:** S · **Needs:** orchestrator decision · **Status:** open

## Why

The offence for wood is −2 for each wooden stack in an offer (20 § The session), with no cap. In the after-probe (seed three-years-p0-1, temperate grassland) the scripted trader of `test/scenarios/three_years_economy.ts` sold the Wildwood its first big offer, 307 ☼ on day 64 with many wooden goods in it, and the standing fell to −76 at once; grudges now heal 3 a year (T-1313), so the Wildwood was still at −67 in year 4 and never traded again. Before T-1314 the same script's first Wildwood offer was small and the standing fell to only −13. A player now sees "they dislike wood" on the row and the verdict before offering (T-1311), so this mostly bites scripts; but one careless offer still costs a people for decades.

## What to do (pick one)

- Cap the wood offence per offer (for example −2 for the first stack, −1 for each other, at most −6 an offer); or
- make the economy script leave out the goods `trade.dislikes(civ, id)` names, so the probes and sweeps measure a sensible player.

## Spec

- `docs/02-systems/20-trade-and-caravans.md` § The session and § Reputation effects; `docs/03-content/caravan-goods.md` § Reputation events.

## Decision

2026-12-17, by the orchestrator: cap the offence per offer. One offer of disliked goods costs at most the offence of one stack times 3 (so -6 for wood), however many stacks it holds, and the warning (T-1311) still shows as soon as such goods are marked. The probe script also leaves disliked goods out, so the economy numbers measure trade, not a grudge.

## Progress

- 2026-12-18: done as decided. `REP_DISLIKED_GOOD` (−2) per disliked good, once per item per session, at most `REP_DISLIKED_OFFER_STACKS` (3) of them charged per offer (−6); the rest count as offered. The three-year script's trade (`test/scenarios/three_years_economy.ts`) offers no good `trade.dislikes` names. Test: `test/unit/trade/t1333-wood-offer-cap.test.ts`; `td_wood_penalty` (3 chairs, −6) unchanged.
- Probe, four years on temperate grassland, with T-1331 on the same branch (year: wealth · trade given/taken · Wildwood standing):
  - three-years-p0-1 (run 50118956732): 1 24,406 · 224/191 · +2; 2 65,370 · 4,411/3,833 · +3; 3 92,072 · 15,934/13,631 · +7; 4 121,870 · 37,247/32,822 · +11. T-1314 after (50058806413): 1 30,840 · 311/262 · −76; 2 88,467 · 3,756/3,193 · −73; 3 100,039 · 5,895/5,040 · −70; 4 129,697 · 9,376/8,181 · −67.
  - three-years-p0-3 (run 50118971276): 1 18,534 · 263/224 · +2; 2 60,874 · 2,910/2,526 · +3; 3 108,752 · 12,010/10,418 · +7; 4 122,498 · 35,232/30,650 · +11. T-1314 after (50058790085): 1 22,823 · 165/137; 2 63,799 · 2,254/1,956; 3 91,099 · 3,960/3,439; 4 125,655 · 12,599/11,012.
  - The Wildwood trades every autumn now (three caravans a year, its year-4 visit 17,658–18,014 ☼ given), so year 4's trade is three to four times T-1314's. Wealth ends a little lower (the crafts go out as trade) and both halls reach the cap of 80.
