# T-1610 — An order below a standing order of the same workshop may never be made, and only says "queued"

**Closed:** 2026-12-25.

**Source:** [play-test 40](../../../reports/audits/2026-12-24-playtest-40.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Spring 22, Year 4, I ordered eight fine meals. On Winter 1 I ordered 16 more, for the midwinter feast. On Winter 13 both still said "queued", and not one had been cooked in three seasons. Above them stood "≥30 Easy meal", which a hall of 60 never lets its one kitchen fill: it eats them as fast as they are cooked. The feast needed 60 good meals and had none.

The order's own page says "Queued: it waits its turn for the workshop and a free worker." It sounds like a matter of hours.

The feast failed the winter before for a like reason: 26 chairs said "queued" for days, and turned out to have "stone out of reach".

## Why

A workshop takes the first order of its list that can be made (`12` § Operation). A standing order that is never filled is always the first.

## How to reproduce

Load `28-y4-wi13` in `out/t-playtest-40-saves/` and open Orders [o].

## What to do

- Say what it waits for: "behind Easy meal (≥30), which is never full", and "[S-↑] moves it up". After a day of waiting, not at once.
- A `once` order comes before a standing one of the same priority. A player who orders a thing now wants it now.
- The feast's page has a line for each thing that is missing; a key there that orders it at the head of the list would spare a hall this.

## Done when

In the save, the eight fine meals are cooked within a few days with no change to the list, or the page says why they are not.

## Decision

- **A `once` order goes before a standing one that is no more urgent** ([12](../../02-systems/12-workshops-and-professions.md) § Work orders, *Turns*), not only one of the same priority: with the same number alone, a player who made the fine meals *more* urgent would have put them behind the easy ones again. A more urgent standing order keeps its place. It holds between the workshop's own orders and the global ones too: every order of the save's hall was a global one.
- **What the hall lives by keeps its place.** The case is real in the carpenter's and the still: twenty doors ordered once under "≥5 Barrel" stop the brewing, and "×5 Distil spirits" under "≥80 Brew drink" drinks up what is left. With less than `HALL_SHORT_DAYS` (7) days of food, or of drink, a standing order for it (for drink, its barrels too) lets only `once` orders for the same go before it. At a kitchen any meal is food, so a feast's meals go first in a hungry hall as well.
- **So does what a planned workshop waits for.** The first comparison showed this one: in `p2-4` seven to ten beds, topped up as dwarves came, went before "≥2 Table" at a carpenter's with few hands, and the kitchen, which is built with a table, was still a plan past day 62 (it stood on day 31 before), with one easy meal cooked by day 112. While a planned workshop waits for something the hall has too few of to spare, the standing order that makes it keeps its place; once the site has it, what was ordered once goes on. Only workshops count, not furniture: a dining hall's dozens of chairs would hold a `once` order back as the easy meals did.
- **No way round.** A `once` order climbs the list as far as the first standing order that keeps its place, and does not pass it by way of a third order above.
- **The status line.** After a day "queued" becomes "behind Easy meal", and in full "Behind ≥30 Easy meal for 12 days, not full yet. [S-↑] moves it up." A standing order behind a `once` one is not helped by moving, so it says "A once order goes first: [p] priority." The wait is kept on the order (`waitingSince`), so it is there after a load.
- **Found on the way.** A global order at work read "queued" once an earlier global order had finished (its job was looked up by its place, not its serial). Mended.
- **Left out:** the key on the feast's page. It has to choose the recipe the hall knows, how many batches, and chairs or tables for the seats, and to count what is ordered already, which is not small. An order added from the Orders panel now goes first by itself.

## Measured

- `28-y4-wi13`, twelve days on, nothing changed in the list: before, no fine meal; after, the first are cooked in the first day and five of the eight orders (30 meals) in three days. Food to be had on the last day 334 before and 343 after, drink 161 and 179, population 60 in both.
- Three scripted years, one run of each before (c9c7b15f7) and after (caca33fc9), at shift 0:

| | meals | drinks (water) | dwarves, end of years 1, 2, 3 | deaths |
|---|---|---|---|---|
| `p0-5` before | 2,609 | 4,182 (0) | 13, 43, 67 | 0 |
| `p0-5` after | 2,608 | 4,185 (0) | 13, 43, 67 | 0 |
| `p2-4` before | 2,108 | 3,473 (0) | 15, 37, 67 | 1 |
| `p2-4` after | 2,248 | 3,736 (312) | 15, 40, 70 | 0 |
| `p2-4`, first try, without the rule for planned workshops | 1,615 | 2,659 (218) | 12, 26, 50 | 6 |

Meals and drinks a dwarf and day are the same in all (0.21, 0.34). The kitchen is on day 31 again. The first try's deaths (four to a wolf pack on days 54 to 57) are not shown to come of the late kitchen. The water after: the script dug its well on day 117 as the drink ran short, which the run before did not. One pair a seed says that nothing broke, not that the halls do better.
