# Wireframe: Trade Session

**Owner:** `ui/screens/trade_session` · **Depends on:** [`../../02-systems/20-trade-and-caravans.md`](../../02-systems/20-trade-and-caravans.md), [`../../03-content/caravan-goods.md`](../../03-content/caravan-goods.md)

Modal over the fortress screen; the simulation is paused while it is shown. `Esc` hides it and the game runs on: the session stays open, and `[t]` in the depot panel shows the screen again with no new trip, with the goods marked as they were left. `[x]` is "done trading": the session ends for this visit (20 § The session).

```
┌────────────────────────────────────────────────────────────────────────────────────────────┐
│ Trading with the Hillfolk · Broker: Solveig Deep»   Trading 4 · Rep +4 · Leaving in 3 days │
├─────────────────────────────────────────────┬──────────────────────────────────────────────┤
│ Their goods                          price  │ Our goods at the depot                  value│
│ ▶ 10 easy meals                     144 ☼   │   30 stone figurines (fine)             270 ☼│
│   [-] 0 [+]                                 │   [-] 30 [+]                                 │
│   5 cheese                           36 ☼   │ ▶ 40 lavish meals (superior)          3,840 ☼│
│   [-] 5 [+]                        = 36     │   [-] 20 [+]                       = 1,536   │
│   10 wool cloth                     120 ☼   │   6 iron bars                            90 ☼│
│   [-] 10 [+]                       = 120    │   [-] 0 [+]                                  │
│   bag of 10 barley seeds             15 ☼   │   4 cut quartz                           48 ☼│
│   [-] 2 [+]                        = 30     │   [-] 4 [+]                        = 48      │
│   2 sheep                            72 ☼   │   3 oak chairs                           27 ☼│
│   [-] 2 [+]                        = 72     │   [-] 0 [+]                                  │
│   …                                         │   …                                          │
├─────────────────────────────────────────────┴──────────────────────────────────────────────┤
│ We take 258 ☼ · We give 1,584 ☼ (their valuation) · They want at least 12% over: 289 ☼     │
│ "A fair offer."                                                                             │
│ [Tab] side [+]/[-] qty [a] all [Enter] Offer [g] Gift [x] Done [Esc] Hide                    │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

Rules of the display:

- The keys line is a row of buttons: a click on a key or the word after it does what the key does (`[Enter] Offer`, `[x] Done`, `[Esc] Hide` and the rest), so a trade can be made with the mouse alone; in graphics mode each key is drawn as a key cap.
- The title names the Broker, the dwarf who holds the title, and the trading skill of the dwarf who trades. When someone else trades (no dwarf holds the title, or the Broker's `trading` labor is off), it names both: "Broker: none (Torgeir Grimfoot trades, skill 0)"; the compact title says "Broker: none (Torgeir Grimfoot trades)" and keeps the skill and reputation at the right.
- The title ends with how long the caravan stays at the depot (20 § Movement step 4, its stay's whole days left, rounded up): "· Leaving in 3 days", and on the last day "· Leaving tomorrow" in the alert colour, the day `CaravanLeaving` warns of ("· Leaving today" if the stay ends within the tick). A compact title keeps it at the right, after the skill and reputation. A caravan not at the depot (on its way, packing) shows no stay.
- Goods are named as the stocks name them, with the plural of `items.md` § Plurals: "40 dung", "50 flour", "70 salt"; a quality-bearing good names its quality past the plain tier, as Stocks does, and goods of two qualities are two rows: "30 stone figurines (fine)", "6 andesite amulets (superior)".
- A good with a name of its own is a row by itself on either side, named as Look names it, with no count: "the skull of Hrolf Notchbrow", "Grimsong, deepsilver warhammer".
- A caged animal is named by the cage and the animal in it: "1 pine cage of a sheep", "2 pine cages of goats"; cages are one row only when they hold the same kind of animal.
- A packed good (20 § Party) is one row named by its container and what it holds: "1 pine barrel of 20 ale", "2 pine bags of 10 barley seeds". Containers are one row only when they hold the same goods (type, material, state and count).
- The left column shows merchant goods grouped as stacks with their *price* (valuation × markup, × `SCARCITY_MARKUP` for a good the site lacks); such a row says "scarce here" (`ui.trade.scarce`) in the alert color after its quantity controls, where the column has room (20 § The scarcity price); a cloth or bandage row says "the hospital wants" (`ui.trade.hospital_wants`; "scarce here · the hospital wants" when both) while the hospitals hold fewer dressings than they want (17 § Player-facing behavior); the right column shows fortress items at the depot with the merchant's *valuation* (which can differ from the stocks panel's value: the header of the right column says "their valuation").
- Both columns merge like stacks, as Stocks does: the item entities with the same item type, material, quality and state (rot stage, wear, enchantment, cellar age) are one row, in the place of the first, summing their counts and full prices or valuations (five stacks of "8 turnip lavish meals" read "40 turnip lavish meals"). Their names use the plural for more than one. Quantity controls operate on the whole displayed row, clamped to its count; selection allocates across its real item ids in reader order, taking up to each entity's count. Offers send those ids and quantities, one trade line per stack; totals use their individual prices, including a partially selected entity. Other materials, qualities or states remain separate rows.
- The footer recomputes on every change: `We take` = Σ price × qty; `We give` = Σ valuation × qty; the requirement line shows the margin percent, rounded to a whole number, and the absolute minimum.
- The merchant's line follows the marks: with nothing marked, "Mark goods to trade: theirs on the left, ours on the right." (dim); with only our goods marked, "Nothing of theirs is marked: [g] gives our 120 ☼ of goods as a gift."; "Not enough. Add 31 ☼ of goods." when short; "A fair offer." when acceptable; "A fair offer, and 40 ☼ more than they ask: some of our goods could stay." when one of our marked goods could be left out and the offer would still be enough. While any good the people take offence at is marked (`trade.dislikes`: wood, or a wand, for the Wildwood), the line begins "We do not care for wooden things." in the bad colour, before the offer is made; the reputation falls only when it is offered (20 § The session). Such a good's row says "they dislike wood" beside its quantity, marked or not. "Where did you get this?" (`ui.trade.star_steel`), once a session, after the first offer that holds star steel, for any civilization; it stands in place of the verdict until the next change.
- The skull of a revenant who is not at rest (18 § The revenant) says "sold, he will not rise here again" (`ui.trade.ends_risings`) beside its quantity on our side, marked or not, in the alert color, whole in its tooltip. Selling it stays a choice.
- An artifact says what it does beside its quantity, every sentence of its traits and its quirk, on either side, whole in its tooltip ("Deephand, steel pick (superior)", "Digs at twice the pace."; one of theirs the site lacks the metal of adds "· scarce here", `ui.trade.old_work_scarce`); one of ours that a warning stands beside (the revenant's, wood to the Wildwood) shows the warning. The merchants' old work (20 § Party) is the first row of their goods.
- An ill-omened artifact of ours has a dim name and says "Ill-omened: no trader will take it." (`ui.trade.ill_omened`) beside its quantity, in the alert color; marking it leaves the quantity at 0 and says the same on the verdict line.
- A seed of ours that a farm plot is set to sow in any season (07 § Farm plots), loose or in a bag, says "a farm sows it" (`ui.trade.farm_sows`) beside its quantity, marked or not, in the alert color where the column has room. While the marked offer would leave the fortress fewer seeds of a species than its next sowing takes, a line under the merchant's line, in the alert color, says so, and the keys line goes a row down: "Leaves 0 turnip seeds: Farm plot #1 sows 10 in Spring." (`ui.trade.seeds_short`; "… 2 farm plots sow 18 in Spring." for several, `ui.trade.seeds_short_plots`; one sentence per species). The next sowing is the first season, from the current one, in which a plot is set to the species and has a tile to sow: one seed for each of its tiles, in the current season only for each tile with no crop yet; the seeds left are the fortress's own of that species, wherever they are, less those of ours marked and plus those of theirs marked. A line too long for its row is cut, the whole in a tooltip.
- The right column is read at each draw: the session opens with the goods at the depot so far, and goods that the haulers bring while it is open join the column. While the depot's `haul_to_depot` jobs remain (`trade.depotHauls`), a line under the column, in the dim colour, says how many: "12 more on the way" (`ui.trade.more_on_way`); the column keeps a row for it.
- After `Offer` succeeds, the columns refresh; bought goods appear in the fortress column (they are now at the depot) and can be hauled away by removing them from the depot afterwards.
- `Gift` requires the left quantities to be all zero.
- `Offer`, `Gift` and `Close` are commands that are applied on a tick. The modal keeps the game paused and advances exactly one command tick for each trade action.
- Keyboard: arrows move within a column, `Tab` switches, `+`/`-` change by 1 (`Shift` by 10), `Home`/`End` set 0/max, `[a]` sets all of the row, or none when all of it is chosen.
- Mouse: click a row to focus, click `[+]`/`[-]`, drag on the quantity to scrub.

At 80 columns each heading remains within its own goods column, with a blank cell before the next column. When the right heading's full label does not fit it says "their value"; an abbreviated or clipped heading registers a tooltip containing the full heading and "their valuation". Reduce spacing and then labels to preserve every number. A compact title reserves the trading skill and reputation at the right and clips the broker caption with a full-title tooltip; compact totals keep all three amounts and the margin visible, with the full valuation explanation in a tooltip. Wider screens retain the full labels where they fit.
