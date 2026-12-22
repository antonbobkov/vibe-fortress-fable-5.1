# 20 Trade & Caravans

**Owner:** `systems/trade` · **Depends on:** [01-world-generation.md](01-world-generation.md), [13-items-and-storage.md](13-items-and-storage.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [10-dwarves.md](10-dwarves.md), [18-threats-monsters-and-raids.md](18-threats-monsters-and-raids.md), [16-combat.md](16-combat.md)

## Purpose

Bring the outside world to the depot three times a year, give the fortress a use for its wealth, and let the player's conduct toward each civilization matter.

## Concepts

- **Caravan**: a party of merchants, guards and pack animals from a civilization, arriving on a fixed season.
- **Depot**: the `trade_depot` building where goods are exchanged.
- **Session**: the modal exchange screen, open while a fortress trader stands at the depot with a merchant.
- **Valuation**: what a merchant thinks an item is worth to them: fortress value × civ preference.
- **Margin**: the profit a merchant requires.
- **Reputation**: −100..100 per civilization.
- **Request**: goods the player asks for next year.

## Rules

### Schedule

| Civilization | Season | From | Arrival day |
|---|---|---|---|
| Hillfolk | summer | year 1 | `rng.int(CARAVAN_DAY_MIN, CARAVAN_DAY_MAX)` |
| Wildwood | autumn | year 1 | same |
| Mountainhome | spring | year 2 | same |

No caravan in winter. A civilization with reputation ≤ `CARAVAN_BAN_REP` or under a ban (`CARAVAN_BAN_YEARS` after traders were attacked) does not come. At temper 4, a caravan has `WEATHER_SKIP_PERMILLE` chance to skip a year ("the passes were closed").

### Party

- Merchants: `MERCHANTS_MIN..MERCHANTS_MAX` (species: `dwarf` for Mountainhome, `human` for Hillfolk, `elf` for Wildwood; all `trader:<civ>`).
- Guards: `GUARDS_BASE + peril × GUARDS_PER_PERIL`, plus 1 when the region has the `twilight_pass` trait, armed from the civ's gear table.
- Pack animals: `mule` (Hillfolk, Mountainhome) or `wildwood_bearer` (an elf carrying a pack), one per `PACK_VALUE` marks of goods, not counting extra goods.
- Goods: generated from `caravan-goods.md` for the civ: a value budget `CARAVAN_VALUE_BASE + renown × CARAVAN_VALUE_PER_RENOWN + reputation × CARAVAN_VALUE_PER_REP`; `REQUEST_SHARE` of the budget is spent on the player's requests first (items that exist in the civ's list), the rest drawn by weight. A good counts its value against the budget; a good worth nothing in the fortress (a load of sand or clay, a bundle of brightleaf: their materials are worth 0) counts `CARAVAN_GOOD_VALUE_MIN` marks a unit instead, in the draw, in the requests and for the pack animals, so every good of a list can come and a request for one brings it. The floor is the caravan's alone: such a good stays worth nothing in the fortress (13 § Value; wealth, renown and the embark do not count it), and the merchant's price of it is nothing, so the merchants hand it over with any accepted offer. Then each extra entry of the list rolls once with its permille, if the reputation allows it, and adds one good on top of the budget. The roll and the good's draws use `world.rngFor('25')`, so the budget and the ordinary draws do not change; extra entries are out of the weighted draw, and a request that finds one (§ Requests) raises its roll instead of spending the request share: to 1000‰ at "high", to its permille plus half the rest at "medium", only at the reputation the entry needs (the Mountainhome's rune vials at reputation ≥ 50; `caravan-goods.md` § Extra goods). Each civ's list is fixed in `03-content/caravan-goods.md`; its flavor: Mountainhome brings metal bars, weapons and armor, picks, anvils, animals, seeds of cave crops, ale, crafts, and at reputation ≥ 50 sometimes rune vials; Hillfolk bring food, cloth, leather, livestock (including horses at reputation ≥ 50), seeds of surface crops, cheese, wine; Wildwood bring seeds and rare saplings (yew), herbs (brightleaf), bows and arrows, cloth, exotic fruit, and at reputation ≥ 50 tame forest animals.
- **Sundries.** Each civilization's list also has `sundries` entries (`caravan-goods.md`, each civilization's Sundries table): raw materials in small lots (5 to 10 units, weight 6 each), drawn like any other entry from the weighted pool, after the list's other entries. Mountainhome: flux stone, coal, charcoal, glowstone, sand. Hillfolk: logs, leather, salt (in bags of 10), clay, dung (in sacks of 10), cured meat, tallow candles, 1–2 camels (live, caged, as any animal entry) when the site's biome is `desert`, `badlands` or `savanna`, and a barrel of 10 honey when the Wildwood's home is farther from the site than the Hillfolk's (the region's `civDistance`, which the local map spec carries; a spec without it, from an older save, has no Hillfolk honey). Wildwood: reeds, nettle fiber, feathers, brightleaf, a barrel of 10 honey, beeswax. Honey is a temperate and savanna good; the Wildwood bring it everywhere, the Hillfolk only where they are the nearer. A sundries entry names its own units: a lot is its count of units, or of containers of the units it names (salt: 1–2 bags of 10), where the other entries take `CARAVAN_BUNDLE_UNITS`. An entry whose name says `(in <biomes>)` is in the list only when the site's biome is one of them, for a draw and for a request alike. The Hillfolk's bricks and pots are ordinary entries of their list. The Hillfolk pay 120% for cured meat and fish (`caravan-goods.md` § Preferences).
- **Blasting oil.** From Year `OIL_FROM_YEAR` (3), a caravan of any civilization brings one cask of blasting oil with `OIL_CARAVAN_PERMILLE` (about one in six), on top of its goods as an extra good (no pack animal), the last good of its list, at its item value (a cask is worth `blasting_oil`'s 10 × its `mult` 30: 300 marks, more than ten powder kegs, before the merchants' markup). The roll is drawn on its own stream, `OIL_STREAM` (`20.oil`), after the goods: the budget, the ordinary and extra draws and every other stream are drawn as they were, and before Year 3 the stream is not even asked for. Of the caravans that roll a cask, `OIL_WAGON_LOST_PERMILLE` (one in four) arrive a wagon short: the cask went off on the road, the caravan brings none and says so (`CaravanOilLost { civ, partyId }`, a note: "The caravan lost a wagon to its own blasting oil on the road."); its other goods are what they were. No list holds blasting oil and it cannot be requested; no kegs or powder are ever sold. On the trade screen a cask's row says what it does, in the alert colour beside its quantity: "Blasting oil: twice a keg's blast. It goes off if its carrier falls." Until it is bought the cask is sealed in the merchants' wagon: fire, heat and a jolt to its carrier leave it be on the map (03 § Blasting, blasting oil); the wagon-short roll is the caravan's own risk.
- Goods are items carried by pack animals (in their `Container`) until unloaded, the merchants' (flag `merchant`) from their creation, so no hauling ever looks at them. Each pack animal and the built depot hold a `Container` of class `wagon` with unlimited capacity, so goods nest and are counted through the ordinary item API.
- **Packed goods.** A good that comes in a container (`caravan-goods.md`: drink ×20 in a barrel, seed and flour ×10 in a bag, a sundry's bags and barrels) stays in it: the unload, the trade and the pack move the container with what it holds, and the two are one good. Only the container is on offer (`trade.merchantItems()`), at the valuation and price of the container and its contents together (§ Valuation), and a trade that moves it moves its contents' owner with it: bought, the barrel and its ale are the fortress's; sold, a fortress barrel of ale is the merchants' with its ale. The trade screen names it by both ("pine barrel of 20 ale"), one row for the containers that hold the same goods.
- A live animal in a goods list is an item: it travels in a pine cage, tame and caged, and its cargo value is its species value plus the cage's item value. It stays the merchant's until the fortress buys it.

### Movement

1. Spawn at `nearestEdgeTo[civ]` (the site's `civEdges[civ]`, a land edge, 02 § Local map specification), the members spread along the edge on tiles from which a walker reaches a depot, or, when no depot is reachable from the edge, on tiles from which it reaches the first (T-519: a mule that arrived in a pocket of the edge that walks nowhere held the caravan's walk to the depot for good, since the walk waits for every member); `CaravanArrived { civ, merchants, guards, animals }` (alert).
2. Find a depot reachable by the caravan's movement class (mules are `walker`; the path must not require stairs for `large` pack animals: mules are size 90, so they are walkers). If none: `CaravanWaiting { civ, partyId, edge, reason }` and wait `DEPOT_WAIT_DAYS`; if a depot appears, proceed; else `CaravanDeparted { reason: no_depot }` and reputation −2. With no depot built the `reason` is `no_depot` (alert: "The Hillfolk caravan waits at the edge for a trade depot."). With a depot built that the caravan cannot reach it is `unreachable`, and the event carries the first built depot (`depotId`): the alert names the depot and the edge, says why and what to do ("The Hillfolk caravan cannot reach Trade depot #1 from the west edge: its pack animals need a way on foot, with no deep water or drop. Bridge the gap, or build a depot on their side."). The event also carries where the way breaks, searched from the tiles the caravan stands on (step 6): `tile`, the caravan's end of the gap, and `depotSide`, the depot's; the alert's focus is `tile`, or the depot when the search finds no gap. While the caravan waits, the depot panel and a refused `[t] trade` say the same of a depot it cannot reach.
3. Walk to the depot; unload: goods move from pack animals into the depot's container flagged `merchant`, a packed good in its container (§ Party); merchants stand inside the depot; guards stand on the tiles around it; animals adjacent. `CaravanAtDepot { civ, partyId, depotId }` (note: "The Hillfolk caravan is at Trade depot #1: [c] or the depot to trade.", focus the depot). Each member's place is chosen when the caravan sets out, and the walk waits for every member; a member whose walk comes back unreachable and whose place can no longer be stood on or walked to (a sapling grown into a tree on the ring, a wall or a building put there) takes another (T-542: a mule's ring tile grew a tree while it walked there, and the caravan stood short of the depot for good): the nearest place of its kind (inside the depot for a merchant, around it for the others) it can walk to, one no other member is bound for first; else the nearest of the other kind; else where it stands.
4. Stay `CARAVAN_STAY_DAYS`, then pack. The stay's clock waits while a raiding party (`RAIDING`: a raid, a siege or bandits) is warned of and still to come, or on the map (18's `coming()` and its active parties), so a caravan that meets a raid's warning at the depot has its whole stay once the raid has gone, unless it is attacked (step 5). Then it packs (goods not sold return to the animals, goods bought go too), walk to the edge, despawn with their own equipment: every departing member's carried or owned gear, including spare daggers, ammunition and container contents, is destroyed through 13 as `left_map`. Dead members' equipment stays with their corpses. A dead pack animal's load lies where it fell, no longer the merchants', and the caravan leaves it (13 § Containers in play, T-579); an unload or a pack moves only the goods that are still the merchants'. `CaravanDeparted { civ, boughtValue, soldValue }`; then the fortress's goods left at the depots go back to stock (§ Moving goods to the depot). The leave has a limit (T-517): `CARAVAN_LEAVE_DAYS` after it began, the caravan departs with whoever is still on the map, wherever they stand (a member that is stuck, downed or still fighting goes with it, as `left_map`), so a caravan never holds the map and the next civilization's arrival.
5. If attacked: a hit from one of the caravan's own members (a guard's arrow through a comrade, 16 § Ranged resolution) is not an attack and changes nothing, so guards never turn on each other. Otherwise the caravan and its party go to `leave` (the clock of the limit starts at the first attack; later attacks, and a merchant's death that packs the caravan, do not restart it); guards fight (16), each holding a target counting as not yet gone, for the first `CARAVAN_GUARD_FIGHT_DAYS` of the leave; after that a guard drops its target and walks to the edge, and attacks no longer set guards' targets; merchants flee toward the edge; if any merchant dies the caravan leaves at once with whatever it can carry; goods left in the depot become the fortress's (`CaravanLost { civ }`). **Blame.** A member's death counts against the fortress only when the fortress caused it: its killer, as the member dies, is a fortress creature (a dwarf, a tame or war animal, a summon a fortress caster called) or a building (a trap). Such a death costs −50 and a `CARAVAN_BAN_YEARS` ban, and a merchant's death −10 more for the lost caravan. Any other death costs the fortress nothing: a comrade's stray arrow (the caravan's guards are careless shooters too, 16 § Ranged resolution, so a guard may shoot its own merchant), a raider's, wild animal's or deep creature's blow, a death with no killer (a fall, a drowning), or a killer already gone when the member dies. A Hillfolk bandit's death is blamed by the same rule: −1 with the Hillfolk only when the fortress killed it. The full list is in `caravan-goods.md` § Reputation events.
6. **Reach.** A civilization's caravan can reach a depot when a walker reaches the depot from a surface tile of that civilization's edge, the tiles step 1 arrives on (`trade.caravanReach(tiles)`). Placing a depot where some caravan cannot reach it says so at once, in the status row and as an alert in the log focused on the depot's tiles: "Trade depot placed where Hillfolk caravans from the west edge cannot reach it: a caravan needs a way on foot, with no deep water or drop." The depot panel keeps the same warning while it is true, and marks where the way breaks (`panels.md` § Depot). Placing a depot where no fortress dwarf can reach it, on one of its tiles or beside it (22's walker labels of the tiles the dwarves stand on; nothing is said while no dwarf stands anywhere), says so the same way, since nothing is built or traded there until a way is made: "Trade depot placed where no dwarf can reach it: build a floor across the water as a bridge, or dig a way." (14 § Constructions, A span of floor). A depot neither side reaches gives both alerts, and the status row says the dwarves'. **The gap** (`trade.caravanGap(civ, tiles)`) is found by a search outward from the depot's tiles, ring by ring over the 26 neighbours, until a ring holds tiles a walker from the caravan's tiles reaches (a waiting caravan's tile, else every surface tile of the edge). The search walks any tile a walker stands on and crosses any other tile (air, deep water, a building that blocks) only level or downward, never through rock, a tree, a boulder or a fortification and never up into the sky. Of that ring's reached tiles, the one nearest the depot in a straight line is the caravan's end of the gap; of the tiles the search passed that a walker reaches from the depot, the one nearest that end is the depot's. A search that visits `CARAVAN_GAP_SEARCH_TILES` tiles without finding one gives no gap.
7. Caravan members eat and drink their own supplies (no needs simulated), and so do its pack animals and the caged animals it sells, at the depot as on the road: none hungers or starves (08 § Pastures and feeding); they never sleep; they are not affected by fortress alerts.

### Moving goods to the depot

`MoveToDepot { itemIds, depotId? }` (from the stocks panel, the depot panel, or a rectangle selection) creates `haul_to_depot` jobs (labor `hauling`, priority `DEPOT_HAUL_PRIORITY`) per item; items at the depot are `forbidden`-like for other jobs (flag `atDepot`). `RemoveFromDepot { itemIds, depotId? }` reverses: it clears `atDepot` and drops the item at the depot, where ordinary hauling takes it again. Both use the first built depot unless `depotId` is given, and both work with no caravan present, so that goods can be prepared before one arrives. A depot holds any number of items.

A caravan's departure (`CaravanDeparted`, whatever its reason) ends the depots' errands: the `haul_to_depot` jobs still waiting are cancelled (a hauler drops what it carries where it stands), and every fortress good at a depot goes back to ordinary stock as `RemoveFromDepot` takes it, bought goods too, so that no order waits on goods kept for a caravan that has gone. Each depot that had any emits `DepotGoodsReturned { depotId, count }` (note: "150 goods taken back from Trade depot #1.", `count` in items). The player marks them again for the next caravan.

### The session

- `TradeOpen { depotId }` requires the caravan at the depot or on its way to it (walking or unloading). Sent while the caravan is on its way, it is remembered (`tradeAsked` on the active caravan, saved) and returns ok; the job is made when the caravan reaches the depot (`CaravanAtDepot`), as if sent then. `TradeCancel` with no session open forgets a remembered request. At the depot it creates a `trade` job, at priority `TRADE_JOB_PRIORITY` (above the depot's hauls, `DEPOT_HAUL_PRIORITY`, so the trader does not wait behind the goods it is to sell) and marked to call its dwarf off interruptible work, for the living Broker if their `trading` labor is enabled and they are not a soldier on duty (16 § Squads: a soldier on duty works no job, 10 § Behavior selection), else for any dwarf with the labor enabled; the job walks the dwarf to the depot; when both an eligible dwarf and a merchant are inside, the session opens and its screen with it (modal, the game pauses while it is shown). A Broker on the sleep errand (asleep, or on its way to bed: 10 § Sleeping), or at a need (eating, drinking, a break) more than `TRADER_AWAY_TICKS` of walking from the depot, while another dwarf with the labor is free of squad duty, has the job issued to any trading dwarf instead (its `brokerAway`); a dwarf who takes it then keeps it when the Broker wakes or comes back, and the depot's line says why another trades ("Bjarni Marblehammer, the Broker, is asleep: another dwarf with the trading labor trades instead.", "…is going to bed: …" on its way there). So a Broker drilling or standing guard with a squad does not hold the trade: another trading dwarf trades in their place, at their own skill, and the trade comes back to the Broker when their squad goes off duty while the job still waits. While the job waits unclaimed, the nearest dwarf it is open to who is at less urgent interruptible work is called off it to the depot (11 § Assignment), so a trader carrying goods to the depot drops the haul and trades with what is there so far; the haulers bring the rest, which the session screen shows as it arrives (`ui-screens/trade-session.md`). The job belongs to that caravan stay and is cancelled as soon as the caravan leaves the depot, including when attacked. If the assigned Broker dies, loses the title, has `trading` disabled or goes on duty, reissue the waiting job for the present eligible Broker, or for any trading dwarf when none is eligible, preserving its priority. Repeating `TradeOpen` while a job waits returns ok and repairs its worker assignment. A worker who becomes ineligible on the completion tick cannot open the session; reissue the job after that completion is removed.
- The screen: left, merchant goods with *their price* (merchant valuation × `MERCHANT_MARKUP`, and × `SCARCITY_MARKUP` for a good the site lacks, marked "scarce here": § The scarcity price); right, fortress goods at the depot with *their valuation* of each, and while goods are still being carried there, how many ("12 more on the way"); the player marks quantities on both sides; totals; the margin line "The merchant wants at least 12% profit"; Offer.
- `TradeOffer { give, take }` lists unique `{ itemId, count }` lines (a bare item id means its whole stack, and a count of zero means the whole stack); both sides are validated before anything changes owner, and only an accepted partial line splits its stack. It is accepted when `Σ valuation(give) ≥ ceil(Σ price(take) × (100 + margin) / 100)` (the margin is not rounded); else `TradeRefused { shortfall }` and the merchant's line "Not enough. Add {shortfall} marks of goods." Accepted: items change owner (bought goods lose `merchant`, sold goods gain it), `TradeCompleted`, trading skill xp `TRADE_XP × (1 + value / 1000)`, reputation `+ clamp(1, 5, floor(Σ price(take) / TRADE_REPUTATION_VALUE))`, and at least `TRADE_REPUTATION_BIG_DELTA` (2) when `Σ price(take)` is over `TRADE_REPUTATION_BIG` (100): a trade of 300 ☼ gives +2.
- An offer with an empty `take` is a gift: reputation `+ ceil(value / GIFT_REPUTATION_VALUE)` (100; a gift of 53 ☼ gives +1), at most `GIFT_REPUTATION_CAP` (+10) per caravan, `GiftGiven`.
- Selling items the civ dislikes (Wildwood: any item with material class `wood`, and any `furniture` made of wood; a channel, 25's wand or staff, counts as wooden whatever its shoe, for this and for its preference): each such item offered gives reputation `REP_DISLIKED_GOOD` (−2), once per item per session, also when the offer is refused and also when the trade then succeeds, but one offer is charged for at most `REP_DISLIKED_OFFER_STACKS` (3) such items, so it costs at most −6 however many it holds (the others count as offered, and a later offer of them costs nothing); the trade screen warns of the dislike as soon as such a good is marked; the successful trade's own reputation is a separate event. The merchant's line says so once per session. A merchant of any civilization who is offered star steel asks "Where did you get this?" once per session (the session's `starSteelAsked`, set by the first offer whose `give` holds an item of `star_steel`, also when it is refused; the trade screen shows the line in place of the verdict until the next change). Killing a caravan member gives −50 and a ban (see § Movement, step 5).
- **A caravan about to leave untraded.** `CARAVAN_LEAVING_WARN_DAYS` (1) before a stay ends, a caravan nothing was traded with this stay (no trade, no gift), with no trade job waiting and none of the fortress's goods at the depot (none brought there for trade, `AtDepot`), raises `CaravanLeaving` once: the alert "The Wildwood caravan leaves tomorrow: [c] [t] to trade." An open session does not keep it back: a session opened with nothing in the depot, its screen hidden while goods are marked, is no trade going on, and the caravan would leave with its goods and no word. Goods still on their way to the depot do not keep it back either. A raid's pause of the stay's clock delays it as it delays the leaving. The trade screen's title says how long the stay has left (`ui-screens/trade-session.md`).
- **The session stays open.** Once a session has opened it stays open until the player is done trading or the caravan leaves the depot; the trader who opened it goes back to work when its job completes. Closing the screen with `Esc` only hides it: the game runs on, the depot's line says "The trade is open, Bjarni Marblehammer, the Broker, trading: [t] shows it.", and the next `[t]` (`TradeOpen`) shows the screen again with no new trip. `[x]` "done trading" (`TradeCancel`) ends the session for the visit, and a later `[t]` sends a trader to the depot again. The session also ends when the caravan packs or is attacked.
- A trade job that reaches the depot while its worker cannot trade (dead, the labor off, no longer the dwarf it is for) is reissued for the dwarf it is now for. One that finds no merchant inside the depot, or its trader not on the depot's footprint, completes without a session and is re-queued once (`retried`); the re-queued job, failing the same way, is dropped.
- A stay that ends (step 4 of § Movement, not an attack) while the `trade` job still waits, with no session open, emits `TradeMissed { civ, depotId, traderId }`: `traderId` is the dwarf the job waited for (its worker, else the Broker it was for, else 0). Its alert says the caravan is leaving without trading and why, in the words of the depot's waiting line (`ui-screens/panels.md` § Depot).

### Valuation

`valuation(civ, item) = value(item) × preference(civ, item.category or item.material class) / 100`, plus the valuation of each item it holds, each by its own preference (a barrel of ale is the barrel's and the ale's; its price likewise counts each part's scarcity price), where `preference` rows are content (a `<group>/* of <material>` row, the Mountainhome's carved fossils at 150 (`craft/*` of `giant_bone`), applies to that group's items of that material before every other row; a `material <id>` row, such as the Mountainhome's pewter at 110, applies to every item of that material before the category and class rows): defaults 100; Hillfolk metal 150, food 80, stone crafts 90; Mountainhome crafts 130, gems 140, deepsilver items 300, food 70, drink 120, spirits 150 (a drink is judged by its material's group, `drink/spirits` before `drink/*`); Wildwood wood 20, cloth 120, herbs 130, animals 150, stone 80. A `material class <class>` row (the Wildwood's bone at 60) comes after the material rows and before the category rows. Hillfolk pay 150 for salt and 130 for glass; the Wildwood 60 for bone, and 100 for reed and its baskets and wicker (reed is not wood: the elves have thought about it and decided reeds are fine). Every civilization pays 200 for star steel (`material star_steel`): there are three bars of it in the world, and none for sale. The Wildwood pay 100 for honey and beeswax (`food/honey`, `food/wax`), below their 110 for food.

### The scarcity price

A merchant good whose material the site lacks (02 § What a site has and lacks: a good of the site's lacks names the material, by its id, a word such as `flux` for its `flux` tag, or its class, more closely than any good of its has) is priced at `price × SCARCITY_MARKUP / 100`, on top of the markup and the preference. Logs on a steppe cost two and a half times what they cost in a forest. The trade screen marks such a good "scarce here" (`trade.isScarce(itemId)`). The offer's `Σ price(take)` is these prices. The fortress's own goods are valued as before. The summary's lacks line is the same list, so the player knows before embarking what will be dear. With no local map spec (a test world) nothing is scarce.

`margin = max(MARGIN_MIN, MARGIN_BASE − tradingSkill × MARGIN_PER_SKILL − reputation / MARGIN_REP_DIVISOR)` percent.

### Requests

`SetRequests { civ, entries: { itemType, material?, priority: 1..3 }[] }` up to `REQUEST_MAX` entries; stored per civ; used by the next caravan's goods generation (`REQUEST_SHARE` of budget, priority weights 3, 2, 1). A request finds the list's entry of its item whose material pool holds the material it names, else the first entry of its item; a request that finds an extra entry raises that entry's roll (§ Party) and spends nothing of the share. The civilizations panel shows the requests and what the last caravan brought: each request by its item and the material it names ("bar: iron", "seed: dimcap"), roughly what it costs (`requestEstimate`: the merchants' price of the smallest lot one draw brings, at common quality, of the material named or the entry's likeliest, a class pool's mean, before preference and scarcity, on a line under the rows for the chosen request: "anvil: about 270 ☼."), and its priority as a word; its editor offers, for an item, each material the civilization's list brings it in. Two requests of one item and material are one row at the higher priority (`panels.md` § Civilizations). A request for a good dearer than the fortress can afford comes once: each draw for a request is the share's until it is spent, but a draw whose price (`MERCHANT_MARKUP` on its value) is more than the fortress's trade of the last year (the valuation of the goods it gave in the trades of the last `DAYS_PER_YEAR` days, at least `REQUEST_AFFORD_MIN`, 100 ☼) is the request's last, so a hall that sells 250 ☼ a year and asks for anvils at high priority gets one anvil, not five. Requests can name a scarce good (logs to a desert, through the Hillfolk's sundries), and the request share brings it as any request; it is priced at the scarcity price.

### Never sold

Never in any list or request: deepsilver below reputation 75 (`DEEPSILVER_SALE_REP`), star steel, anything aged or vintage (a list names no age), silk cloth (they buy it), giant skulls, wyrmscale and hollow ichor (`NEVER_SOLD_ITEMS`, `NEVER_SOLD_MATERIALS`). A goods entry whose material pool is a class (`metal` crafts) never draws a never-sold material from it, so no caravan brings star steel. `SetRequests` naming one is refused with `not_traded`, and the requests editor refuses it with "The {civ} do not trade in that."; a request for deepsilver made at reputation 75 that has fallen below it is not brought.

### Reputation effects

| Reputation | Effect |
|---|---|
| ≤ −50 | No caravan |
| −49..−1 | Margin higher; smaller budget |
| 0..49 | Normal |
| 50..100 | Larger budget; rare goods (horses, yew, forest animals); Mountainhome: immigration size bonus (21) |

The reputation bands are *unmeasured*.

Reputation drifts toward 0 each year: a favour (above 0) by `REP_DRIFT_FAVOUR_PER_YEAR` (1), a grudge (below 0) by `REP_DRIFT_GRUDGE_PER_YEAR` (3), so one trade a year with a people keeps its standing rising and an insult fades within a few years. Reputation is kept with its fraction and shown as a whole number (rounded) everywhere a player reads it: the Civilizations panel, its log, the trade title.

## State

- `schedule: Record<Civ, { nextArrivalTick, banUntilYear }>`, `activeCaravan: partyId | 0` (one at a time; if two would overlap, the second waits a day at the edge), `reputation` in `fortress`, `requests: Record<Civ, Request[]>`, `depotItems: Set<EntityId>` (fortress items at the depot), `merchantItems: Set<EntityId>`, `session: { depotId, traderId, merchantId, give, take, woodOffered, woodWarning, starSteelAsked? } | null` (`starSteelAsked` omitted while false), `lastBrought: Record<Civ, itemType[]>`.
- Rng stream.

## Interfaces

### Reader

- `trade.activeCaravan()` (civ, state, days remaining, depot, whether a trade was asked for on its way), `trade.schedule()` ("Hillfolk: summer", never the day), `trade.isBanned(civ)`
- `trade.reputation(civ)`, `trade.marginPercent(civ)`, `trade.valuation(civ, itemId)`, `trade.price(civ, itemId)` (with the scarcity price), `trade.isScarce(itemId)` (a merchant good priced at the scarcity price), `trade.dislikes(civ, itemId)` (a good that people take offence at when offered: wood, or a wand, to the Wildwood), `trade.affordable()` (the fortress's trade of the last year, at least `REQUEST_AFFORD_MIN`: a request dearer than it comes once)
- `trade.depotItems()`, `trade.merchantItems()` (the merchants' goods, a packed good's container but not what it holds), `trade.requests(civ)`, `trade.lastBrought(civ)`
- `trade.depotHauls(depotId)` — fortress goods still being carried to that depot: its waiting `haul_to_depot` jobs
- `trade.caravanReach(tiles)` — for each trading civilization, its edge and whether a walker from that edge reaches any of `tiles` (§ Movement step 6)
- `trade.caravanGap(civ, tiles)` — where that civilization's caravan's way to `tiles` breaks: `{ tile, depotSide }`, or null when it reaches them or no gap is found (§ Movement step 6)
- `trade.sessionOpen()`, `trade.session()` — the open trade session (depot, trader, merchant, both sides of the offer; a copy), or null
- `trade.reputationLog(civ)` — the reputation changes with a civilization, each with its tick, delta and reason

### Commands

`MoveToDepot`, `RemoveFromDepot`, `TradeOpen`, `TradeOffer`, `TradeCancel`, `SetRequests`.

### Events consumed

`DayPassed`, `SeasonChanged`, `YearPassed` (drift), `BuildingCompleted` (depot appears), `CreatureDied` (caravan members and reassignment after Broker death), `TitleAssigned` (reassign the waiting job when the Broker changes), `AttackResolved` (attacked), `JobCompleted` (trade job arrival), `WealthChanged` (renown via 18's reader), `RaidArrived` (caravan guards engage automatically through factions).

### Events emitted

`CaravanArrived`, `CaravanOilLost { civ, partyId }` (§ Party, blasting oil), `CaravanWaiting { civ, partyId, edge, reason, depotId?, tile?, depotSide? }`, `CaravanAtDepot { civ, partyId, depotId }`, `CaravanDeparted`, `CaravanLost`, `TradeCompleted { civ, givenValue, receivedValue }`, `TradeRefused`, `TradeMissed { civ, depotId, traderId }`, `CaravanLeaving { civ, partyId, depotId }`, `DepotGoodsReturned { depotId, count }`, `GiftGiven`, `ReputationChanged { civ, delta, reason }`, `CaravanAttacked { civ }`.

### Registrations

Job producer `trade` (`haul_to_depot`, `trade`); panel `civilizations` (reputation per civ with a one-line reason history, schedule, requests editor, last brought); panel `depot` (when a depot is selected: items at depot, move goods, open trade); the modal `trade session` screen; announcements: `CaravanArrived` (alert), `CaravanWaiting` (alert; with `reason: unreachable` the line naming the depot and the edge), `CaravanAtDepot` (note), `CaravanOilLost` (note, `announce.oil_wagon_lost`), `CaravanDeparted` (note), `CaravanLost` (alert), `TradeCompleted` (note), `TradeMissed` (alert: "The Hillfolk caravan is leaving without trading." and the reason), `CaravanLeaving` (alert, `announce.caravan_leaving`), `DepotGoodsReturned` (note), `ReputationChanged` with a negative delta (note with reason).

## Player-facing behavior

- Caravans render as `☺` in the civ's color (Mountainhome yellow, Hillfolk tan, Wildwood green), guards as the same with a shield glyph in the inspector, mules as `m`.
- The trade session screen is the one place with a two-column table and quantity fields; each column merges like stacks into one row (item type, material, quality and state), and an offer still names each stack; keyboard: arrows and +/−, `[a]` all of a row or none, Tab between columns, Enter to offer; mouse: click rows, drag quantities. A category picked for the depot in Stocks leaves its rotten and rotting goods behind unless its row names them ([panels.md](../04-implementation/ui-screens/panels.md) § Depot).
- Hints: "Build a trade depot before summer", "The Wildwood pay poorly for wood and remember who sells it", "Ask for what you need: requests shape next year's caravan".

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `CARAVAN_DAY_MIN` / `CARAVAN_DAY_MAX` | 5 / 18 | Arrival day within the season (*unmeasured*) |
| `CARAVAN_BAN_REP` | −50 | *unmeasured* |
| `CARAVAN_BAN_YEARS` | 2 | *unmeasured* |
| `WEATHER_SKIP_PERMILLE` | 150 | At temper 4 (*unmeasured*) |
| `MERCHANTS_MIN` / `MERCHANTS_MAX` | 2 / 3 | *unmeasured* |
| `GUARDS_BASE` / `GUARDS_PER_PERIL` | 2 / 1 | *unmeasured* |
| `PACK_VALUE` | 800 | Marks of goods per pack animal (*unmeasured*) |
| `CARAVAN_VALUE_BASE` | 2500 | *unmeasured* |
| `CARAVAN_VALUE_PER_RENOWN` | 150 | *unmeasured* |
| `CARAVAN_VALUE_PER_REP` | 20 | *unmeasured* |
| `REQUEST_SHARE` | 30 | Percent (*unmeasured*) |
| `CARAVAN_GOOD_VALUE_MIN` | 1 | Marks a unit that a good worth nothing counts for in the goods draw and the requests (*unmeasured*) |
| `REQUEST_MAX` | 8 | *unmeasured* |
| `DEPOT_WAIT_DAYS` | 3 | *unmeasured* |
| `CARAVAN_GAP_SEARCH_TILES` | 40000 | Tiles the search for where a caravan's way breaks visits at most (*unmeasured*) |
| `CARAVAN_STAY_DAYS` | 5 | *unmeasured* |
| `RAIDING` | raid, siege, bandits | The party kinds whose warning or presence stops a stay's clock (§ Movement step 4) |
| `CARAVAN_LEAVE_DAYS` | 2 | Days from the start of a leave until the caravan departs with whoever is still on the map (*unmeasured*) |
| `CARAVAN_GUARD_FIGHT_DAYS` | 1 | Days of a leave in which guards keep fighting before they walk to the edge (*unmeasured*) |
| `DEPOT_HAUL_PRIORITY` | 3 | *unmeasured* |
| `TRADE_JOB_PRIORITY` | 2 | The `trade` job's priority, above the depot's hauls (*unmeasured*) |
| `TRADER_AWAY_TICKS` | 200 | Ticks of walking from the depot beyond which a Broker at a need leaves the trade to another trading dwarf (*unmeasured*) |
| `MERCHANT_MARKUP` | 120 | Percent (*unmeasured*) |
| `SCARCITY_MARKUP` | 250 | Percent of the price of a merchant good the site lacks (*unmeasured*) |
| `DEEPSILVER_SALE_REP` | 75 | Reputation at which deepsilver is sold and may be requested |
| `OIL_FROM_YEAR` | 3 | The first year a caravan may bring a cask of blasting oil |
| `OIL_CARAVAN_PERMILLE` | 167 | A caravan from that year brings one cask, about one in six (*unmeasured*) |
| `OIL_WAGON_LOST_PERMILLE` | 250 | Of those, the caravans that lost the cask's wagon on the road (*unmeasured*) |
| `OIL_STREAM` | `20.oil` | The stream the cask's rolls draw on, so no other draw moves |
| `MARGIN_BASE` / `MARGIN_MIN` | 15 / 3 | Percent (*unmeasured*) |
| `MARGIN_PER_SKILL` | 0.5 | Percent per trading skill level (*unmeasured*) |
| `MARGIN_REP_DIVISOR` | 20 | *unmeasured* |
| `TRADE_XP` | 15 | *unmeasured* |
| `REQUEST_AFFORD_MIN` | 100 | The least the fortress is taken to afford for a request, in ☼ (*unmeasured*) |
| `CARAVAN_LEAVING_WARN_DAYS` | 1 | Days before a stay ends that an untraded caravan says it leaves |
| `REP_DISLIKED_GOOD` / `REP_DISLIKED_OFFER_STACKS` | −2 / 3 | Reputation for each disliked good offered; the most of them one offer is charged for (*unmeasured*) |
| `REP_DRIFT_FAVOUR_PER_YEAR` | 1 | A favour's fade toward 0 a year (*unmeasured*) |
| `REP_DRIFT_GRUDGE_PER_YEAR` | 3 | A grudge's fade toward 0 a year (*unmeasured*) |
| `TRADE_REPUTATION_VALUE` | 500 | ☼ of goods taken per point of a trade's reputation, up to 5 (*unmeasured*) |
| `TRADE_REPUTATION_BIG` / `TRADE_REPUTATION_BIG_DELTA` | 100 / 2 | A trade taking more than 100 ☼ gives at least +2 (*unmeasured*) |
| `GIFT_REPUTATION_VALUE` / `GIFT_REPUTATION_CAP` | 100 / 10 | ☼ of gift per point, rounded up; most points a caravan's gifts give (*unmeasured*) |

Goods lists and preferences are content.

## Extension points

- Haggling as a mini-interaction: a second offer with a small margin discount.
- Buying information (maps, threat warnings) as a service item.
- Diplomatic envoys and treaties: a party purpose `envoy` with a dialog screen.
- Player-sent trade expeditions: a squad order to leave the map with goods and return next season with a result computed off-map.
