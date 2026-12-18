# T-1372 — An open trade session with an empty depot hides "the caravan leaves tomorrow", and the trade screen never says how long they stay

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
