# T-909 — bars, stone and logs left at the trade depot have no stockpile with room

**Source:** [T-906's work file](../archive/tasks/T-906-depot-haul-backlog.md), its traces 47684325217 (`three-years-p2-6`, shift 100) and 47684327875 (`three-years-p4-4`, shift 150) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-906 raised the hauls of the goods left at the trade depot to the caravan's deadline priority (`clearDepot`), and the bought seed now leaves the depot within days. What still lies there for weeks has no haul job at all: 13 holds it in `noHome` as `full` (`items.haulState`), every stockpile that accepts it being out of room. On T-906's change (run 47638516850), daily, of the goods that had lain at the depot five days or more:

- `three-years-p2-6` at shift 100: 2,253 stack-days of bought bars, 1,437 of the fortress's own stone and 1,419 of its logs (exports returned when a caravan left), 353 of bought logs, all `full`;
- `three-years-p4-4` at shift 150: 2,275 stack-days of bought stone (flux), 1,643 of own stone, 1,227 of bought logs, 1,014 of bought bars, all `full`.

Over that sweep the bought bars lay at the depot a median of 28 days at peril 2 and 12.5 at peril 4 (the 90th percentile 158 and 84), and the parties carried off 167 and 153 units of them there over the four shifts; bought stone 251 at peril 4. At peril 0 the bought seed (bags of it) stays at the depot to the end in most fortresses, 3,047 units over the four shifts, also with no room.

## What to do

- Find which stockpiles take the bars, the flux and the logs once the fortress eats below (`surfaceGoods`, the ore and flux lanes, the fuel store), and what fills them (the mine's stone, the logs of the timber plan).
- Decide the script's answer as a player would: room for the bought goods (a bar store below, a larger surface stockpile, the mine's surplus stone dumped or quarried less), and judge it by a paired sweep with `depot_watch.ts`.

## What the trace found

Traced with a read-only room trace in `depot_watch.ts` (`T909_TRACE=1`): every fifth day, each stockpile's tiles, the tiles that hold something and its free slots (13's `freeSlots`: empty tiles that no haul holds), what lies on it, the haul jobs bound for it by state, age and where their good lies, and the goods with no home (`full` or none) by where they lie; every 25th day, the oldest hauls in detail. Runs on branch `t909-trace` (master `8643bbcb` and the trace): `three-years-p4-4` at shift 150 (47709965779, 47711313224), `three-years-p2-6` at shift 100 (47708740821), `three-years-p0-5` at shift 0 (47708755853, 47709974646).

- **At perils 2 and 4 the stores were not full of goods. They were full of promises.** 13 holds a stockpile's slot for a haul from the moment the haul is made, claimed or not, and the hauls to the general stockpiles (priority 6) waited behind the fortress's routine work (5) for months, never claimed (`claimedTick` 0), their goods in reach:
  - `p4-4`: the surface stockpile (30 tiles) held 0 to 4 goods from day 160 and had a free slot at three looks of 63 from day 25 to the end; its tiles were promised to the clothing of dead raiders some twenty tiles outside the gate (hauls 50 to 181 days old), a charcoal and a fiber. The ore store (24 tiles) never held an ore and never had a free slot: each tile was promised to an ore in the drifts, its haul up to 120 days old. The flux store's 6 tiles the same. The seed store (20 tiles) held 11 to 15 stacks, its other tiles promised to the harvest's seed lying on the fields (hauls 58 to 83 days old).
  - `p2-6`: the surface stockpile (32 tiles) held 2 goods and had no free slot at day 300; the ore store (24) and the flux store (6) empty and fully promised.
  - The fuel store stood on one workshop site (9 tiles) on both, holding 5 to 8 logs, bars and charcoal, its other tiles promised.
  - So the bought bars, flux, logs and seed found no slot and had no home (`full`), and with no haul there was nothing for T-906's `clearDepot` to raise.
- **At peril 0 the surface stockpile is full in fact.** `p0-5`'s general stockpile (32 tiles, everything) held 17 ore, 7 bags of seed, barrels and buckets, with 2 tiles held by waiting hauls; the fortress never eats below, so it has no seed store, fuel store or bar store, and the seed bought, 96 units, lay at the depot to the end, the harvest's seed on the fields (129 stacks on day 300).
- Not the mine's stone: little raw stone lay on any stockpile at perils 2 and 4 (T-902's finding too), and at peril 0 the ore and the bags filled it.

## Decisions made in the work

- **No rule changed; 13's text is corrected to the rule as played.** 13 § Stockpiles said a slot is reserved "when a haul job is claimed", while the algorithm (`algorithms/jobs-and-hauling.md` § Wants-hauling) and the code reserve it when the haul is made, and 13's own `noHome` paragraph reads that way. The conservative reading keeps the behaviour: changing when a haul holds its slot moves every fortress's hauling and needs its own measurement. 13 now says a haul holds its slot from the moment it is made, claimed or not, so a stockpile whose hauls wait has no room for anything else, and that the player raises its priority. Whether a waiting haul should hold its slot at all is filed ([T-NEW](T-NEW-waiting-haul-holds-slot.md)).
- **The script's answer, as a player's:** a player who sees goods at the depot and a store below that looks empty raises the store's priority (T-901 did so for the dressings), and gives the bars a place of their own.
  - **The stores of what the caravans sell haul at the larder's priority** (`HAUL_PRIORITY_FOOD`, 5): the seed store, the fuel store (logs and fuel), the flux store, and the new bar store. Their hauls are then routine work, taken nearest first among it, so their tiles fill or free. The ore store and the surface stockpile stay at the general priority: the caravans sell no ore, and the surface stockpile's waiting hauls are to goods outdoors (raiders' clothing), where raising them would send haulers out past the gate.
  - **A bar store below** (`keepBarsBelow`): once the fortress eats below, a block of rock `BAR_STORE_W` by `BAR_STORE_H` (3 by 4) off a corridor of the hall level is dug (`hallBlockSite`, through `keepHallStore` as the seed and dressings stores are) and made a stockpile of `bar/metal`; the fuel store and the surface stockpile then keep only the bars that are fuel (`FUEL_BARS`). The fuel store stood on one to three workshop sites and filled with logs and charcoal; twelve tiles of bars (a stack of five a tile) hold the steel and iron bought and smelted.
  - **A calm fortress digs its seed store** (`SEED_STORE_CALM_DAY`, the first day of summer, before the summer caravan): where no ambush comes the fortress never eats below, and its seed went to the full general stockpile. Its surface stockpile then keeps everything but the seed (`surfaceGoods` keeps food and drink where the fortress does not eat below).
- **The surface stockpile is not found on six of the thirteen seeds where ambushes come** (`(cx − 1, cy + 6)`, `p2-2`, `p2-4`, `p2-5`, `p4-3`, `p4-5`, `p4-6`; and `p0-1`, `p0-3`): there its filter is never changed, by T-580, T-889, T-901 or this task. Filed, not fixed here ([T-NEW](T-NEW-surface-stockpile-not-found.md)): it moves those seeds' timelines for reasons of its own.
- **The bought drink**, the good the parties carry off most from the depot, is outside this task's goods; filed ([T-NEW](T-NEW-drink-at-the-depot.md)).
- **Not done:** a larger surface stockpile (at perils 2 and 4 it was empty, its tiles promised), less stone quarried (the stone did not fill anything) and the own stone returned from the depot, which goes to the surface stockpile beside T-902's quarries.
- **No new fun feature.**
