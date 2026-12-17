# T-1333 — One offer of many wooden goods costs the Wildwood's standing for good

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
