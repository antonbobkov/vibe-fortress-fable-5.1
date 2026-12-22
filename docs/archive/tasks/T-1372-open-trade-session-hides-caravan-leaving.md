# T-1372 — An open trade session with an empty depot hides "the caravan leaves tomorrow", and the trade screen never says how long they stay

**Closed:** 2026-12-22, in 0411c6723.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 3) · **Severity:** major (a whole caravan lost, with no warning) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`): the Wildwood caravan reached the depot on Autumn 12, Year 1.

- I appointed a broker (Units → [t]) and opened the trade screen. The depot held nothing to sell: the wagon's clothing was all worn and there were no crafts yet. I closed the screen to mark goods in Stocks.
- The session stayed open. 20 § CaravanLeaving is raised only with "no session open and no trade job waiting", so the "leaves tomorrow" warning never came.
- On Autumn 17 the caravan left, taking its 56 goods back. That was the first word.
- The trade screen shows the caravan's goods and prices but not how many days they will stay (`CARAVAN_STAY_DAYS` 5). So a player who opens it to see what they have cannot tell the clock is running.

On a reload I marked seed and charcoal for the depot and bought 42 strawberries. That was the fortress's only trade of the year.

The rule makes sense while a trade is going on. An open session with nothing in the depot and nothing hauling to it is not a trade going on.

## What to do

- Raise CaravanLeaving unless a trade job is waiting or the depot holds goods marked for trade. An open session alone should not suppress it.
- Show the days left on the trade screen's title row: "Wildwood caravan · leaves in 2 days".

## Spec

- `docs/02-systems/20-trade-and-caravans.md` (§ Caravan stay, CaravanLeaving).
- `docs/04-implementation/ui-screens/panels.md` (§ Trade).

## Tests

- A system test: with a session open, an empty depot and no trade jobs, CaravanLeaving is raised the day before the caravan leaves.
- A UI test: the trade screen's title shows the days left.

## Decision

- **"Goods marked for trade" means goods at the depot.** The warning is kept back by a trade job still waiting, or by any of the fortress's goods in the depot (`AtDepot`, not the merchants'). Goods still on their way (a `depot:` haul waiting) do not keep it back: the caravan leaving tomorrow is news the player marking goods still needs.
- **The title row's words.** "· Leaving in 3 days", "· Leaving tomorrow" on the last day (the day `CaravanLeaving` warns of; the stay's whole days left, rounded up, as the trade reader's `daysRemaining` already counts them), "· Leaving today" if the stay ends within the tick; the last-day words are in the alert colour. Only while the caravan is at the depot. The compact title keeps them at the right with the skill and reputation, so at 1280 × 800 the Broker's name is clipped in the graphics golden `iso/gui-trade` (its tooltip keeps the whole title); the owner's screen is 1920 × 1080, where the whole title fits.
- **Spec home.** The trade screen's rules live in `docs/04-implementation/ui-screens/trade-session.md` (not `panels.md` § Trade, which does not exist): the title rule and the wireframe's title row are edited there.

## Progress

- Done: rule, title row, spec edits (20 § The session, trade-session.md), tests (`test/unit/trade/t1372-open-session-caravan-leaving.test.ts` fails without the fix; `test/unit/ui/t1372-trade-title-days-left.test.ts`).
- Expectations changed: `t332-panels-trade`, `t1311-trade-session-words`, `t623-caravan-depot` titles now end with "· Leaving in 3 days" (their mocked caravan stays 3 days); at t332's 80 columns the title is the compact one. Golden `iso/gui-trade` re-recorded (the title row).
- Screenshots (1920 × 1080): `out/t-trade-cloth-shots/01-trade-title-3-days.png`, `02-trade-title-leaving-tomorrow.png`.
- World hashes and `test/golden/render/` unchanged: no sweep (the rule changes only when an alert is raised).
- CI run 51014383518 green on the merged head (e2e: 64 passed); closed.
