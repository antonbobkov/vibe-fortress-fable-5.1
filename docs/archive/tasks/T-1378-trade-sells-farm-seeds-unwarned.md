# T-1378 — Marking "seed" for trade sells every turnip seed the farm plot is set to sow, with no word

**Closed:** 2026-12-22, in 529a14eb9.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 9) · **Severity:** minor (the player chose it, but a year's farm hangs on it) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`), the Wildwood caravan, Autumn 12, Year 1. The fortress had nothing made to sell. In Stocks I marked the whole "seed" category for the depot ([t], Space), which is the quick way to raise trade goods. The broker sold all of it for 42 strawberries.

On Spring 1, Year 2: "Farm plot #1 has no turnip seeds." The only farm was set to turnip for spring and summer, and every turnip seed had gone to the Wildwood.

The trade screen already marks what the fortress needs. Linen showed "the hospital wants". Nothing marked seeds that a farm plot is set to sow. Neither Stocks' [t] nor the trade screen warned.

## What to do

- On the trade screen, mark a seed a farm plot is set to sow in a coming season: "a farm sows it" (as "the hospital wants").
- When the offer would leave fewer seeds of a species than its plots' tiles for the next season that sows it, add a line under the offer: "Leaves 0 turnip seeds: Farm plot #1 sows 10 in Spring."
- Maybe: Stocks' [t] on a category skips seeds a plot needs, keeping the plot's tile count, and says so ("kept 10 turnip seeds for Farm plot #1").

## Spec

- `docs/02-systems/20-trade-and-caravans.md` (§ Trade screen, the "wants" marks).
- `docs/04-implementation/ui-screens/panels.md` (§ Stocks [t]; § Trade).

## Tests

- A UI test: with a plot set to turnip, the trade screen marks turnip seeds; an offer of all of them shows the "leaves 0" line.

## Decision

- **The mark** is on our side only: a seed of ours (loose or in a bag) whose species a farm plot is set to sow in any of its four seasons reads "a farm sows it" beside its quantity, marked or not, as "they dislike wood" does (which comes first, as it does over the merchant side's marks). The merchants' seeds get no mark: buying seeds a plot sows is never the danger, and "the hospital wants" stays the merchant side's only want.
- **The next sowing** of a species is the first season, counting from the current one, in which some plot is set to it and has a tile left to sow: one seed for each of those plots' tiles, and in the current season only for each tile with no crop yet (a plot sown already this season needs nothing more now). All four seasons are "coming" in a year's round; a species whose plots are all sown this season and set to it in no other season has no next sowing and draws no line.
- **The seeds left** are the fortress's own of that species, wherever they lie (13's count of every flag but the merchants' and foreign: in stock, reserved, at the depot, forbidden), less ours marked and plus theirs marked: an offer that buys back what it sells is not warned.
- **The line** goes under the merchant's line, in the alert colour, and the keys line drops one row while it shows (the screen has the rows at 1920 × 1080); several species are one sentence each on that line, cut with a tooltip if too long. A plot is named ("Farm plot #1 sows 10 in Spring."), several are counted ("2 farm plots sow 18 in Spring.").
- **Stocks' [t] — done, not left as a maybe.** The play-tester's mistake began there, and seeds hauled to the depot are lost to the plots even unsold (an item at the depot is not available). A pick of a row over the rows of like stacks (a category, or a type's row such as the folded `seed` row) keeps back whole seed stacks of each sown species, in ascending id, until what stays in the fortress (not at the depot nor marked) reaches the species' next sowing as above; a row of like stacks (`turnip`) or a stack's row names its seeds and takes them all, as it takes stale food. Whole stacks, because `MoveToDepot` moves whole items: a pick may keep a few more than the sowing needs. The selection line counts them ("[t] move 8 (12 seeds kept)"), and the status line after `[t]` names them ("Kept 12 turnip seeds for Farm plot #1."). Not a simulation change: the pick is the panel's, and `MoveToDepot` is unchanged.

## Progress

- [x] `src/ui/farm-seeds.ts` (next sowings, seeds in an item, shortfalls), the trade screen's mark and line, Stocks' pick.
- [x] Spec: 20 § The session (the screen), `ui-screens/trade-session.md` (Rules of the display), `ui-screens/panels.md` § Depot (the pick).
- [x] Tests: `test/unit/ui/t1378-trade-farm-seeds.test.ts`, `test/unit/ui/t1378-depot-pick-keeps-seeds.test.ts`.
- [x] Screenshots (1920 × 1080, graphics and glyphs): `out/t-jobs-trade-seeds-shots/t1378-*`.
- [x] Merged origin/master (dab131182, with T-1372's title change in the same file); CI 51029191132 green (7600 unit tests, e2e 64 passed). No sweep: UI only.
