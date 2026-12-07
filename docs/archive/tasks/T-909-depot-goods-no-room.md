# T-909 — bars, stone and logs left at the trade depot have no stockpile with room

**Closed:** 2026-12-07, in b6650476.

**Source:** [T-906's work file](T-906-depot-haul-backlog.md), its traces 47684325217 (`three-years-p2-6`, shift 100) and 47684327875 (`three-years-p4-4`, shift 150) · **Size:** M · **Needs:** — · **Status:** open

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

- **No rule changed; 13's text is corrected to the rule as played.** 13 § Stockpiles said a slot is reserved "when a haul job is claimed", while the algorithm (`algorithms/jobs-and-hauling.md` § Wants-hauling) and the code reserve it when the haul is made, and 13's own `noHome` paragraph reads that way. The conservative reading keeps the behaviour: changing when a haul holds its slot moves every fortress's hauling and needs its own measurement. 13 now says a haul holds its slot from the moment it is made, claimed or not, so a stockpile whose hauls wait has no room for anything else, and that the player raises its priority. Whether a waiting haul should hold its slot at all is filed ([T-915](../../work/T-915-waiting-haul-holds-slot.md)).
- **The script's answer, as a player's:** a player who sees goods at the depot and a store below that looks empty raises the store's priority (T-901 did so for the dressings), and gives the bars a place of their own.
  - **The stores of what the caravans sell haul at the larder's priority** (`HAUL_PRIORITY_FOOD`, 5): the seed store, the fuel store (logs and fuel), the flux store, and the new bar store. Their hauls are then routine work, taken nearest first among it, so their tiles fill or free. The ore store and the surface stockpile stay at the general priority: the caravans sell no ore, and the surface stockpile's waiting hauls are to goods outdoors (raiders' clothing), where raising them would send haulers out past the gate.
  - **A bar store below** (`keepBarsBelow`): once the fortress eats below, a block of rock `BAR_STORE_W` by `BAR_STORE_H` (3 by 4) off a corridor of the hall level is dug (`hallBlockSite`, through `keepHallStore` as the seed and dressings stores are) and made a stockpile of `bar/metal`; the fuel store and the surface stockpile then keep only the bars that are fuel (`FUEL_BARS`). The fuel store stood on one to three workshop sites and filled with logs and charcoal; twelve tiles of bars (a stack of five a tile) hold the steel and iron bought and smelted.
  - **A calm fortress digs its seed store** (`SEED_STORE_CALM_DAY`, the first day of summer, before the summer caravan): where no ambush comes the fortress never eats below, and its seed went to the full general stockpile. Its surface stockpile then keeps everything but the seed (`surfaceGoods` keeps food and drink where the fortress does not eat below).
- **The surface stockpile is not found on six of the thirteen seeds where ambushes come** (`(cx − 1, cy + 6)`, `p2-2`, `p2-4`, `p2-5`, `p4-3`, `p4-5`, `p4-6`; and `p0-1`, `p0-3`): there its filter is never changed, by T-580, T-889, T-901 or this task. Filed, not fixed here ([T-916](../../work/T-916-surface-stockpile-not-found.md)): it moves those seeds' timelines for reasons of its own.
- **The bought drink**, the good the parties carry off most from the depot, is outside this task's goods; filed ([T-917](../../work/T-917-drink-at-the-depot.md)).
- **Not done:** a larger surface stockpile (at perils 2 and 4 it was empty, its tiles promised), less stone quarried (the stone did not fill anything) and the own stone returned from the depot, which goes to the surface stockpile beside T-902's quarries.
- **No new fun feature.**

## Measurements

At `955e2010` (the change) against `t909-base`, master `8643bbcb`.

- **Paired sweep**: change 47715244444 against base 47710170718: **pass**. Deaths 127.5 → 109.25, **−18.25** (± 12.79 floor, −1.43 noises); living 1078.25 → 1091.5, **+13.25** (± 36.3 floor, +0.37 noises); deaths rose in 25 seed-shifts and fell in 25 (0 noises); 80 of 80 timelines moved. By peril: peril 0 deaths 1.5 → 1.25, living 490.5 → 488.75; peril 2 deaths 48.75 → 43, living 366.75 → 388; peril 4 deaths 77.25 → 65, living 221 → 214.75. Nothing at 1.5 noises.
- **The depot** (`depot_watch.ts`; summed over the sweep's four shifts, base → change):

  | | Peril 0 | Peril 2 | Peril 4 |
  |---|---|---|---|
  | Bought bars at the depot, unit-days | 49,058 → 65,538 | 70,081 → 13,373 | 18,409 → 5,639 |
  | Bought bars the parties carried off the depot, units | 0 → 0 | 167 → 62 | 166 → 73 |
  | Bought seed at the depot, unit-days | 231,472 → 93,489 | 69,808 → 50,724 | 38,855 → 34,878 |
  | Bought seed left at the depot at the end, units | 3,047 → 1,082 | 454 → 304 | 193 → 129 |
  | Bought seed the parties carried off the depot, units | 0 → 0 | 373 → 312 | 1,112 → 307 |
  | Bought stone (flux) at the depot, unit-days | 58,931 → 50,227 | 15,687 → 23,964 | 29,723 → 35,323 |
  | Bought stone the parties carried off, units | 0 → 0 | 19 → 23 | 248 → 340 |
  | Bought logs at the depot, unit-days | 3,044 → 4,289 | 8,913 → 10,413 | 9,382 → 7,147 |
  | The fortress's own stone at the depot, unit-days | 66,477 → 67,112 | 55,384 → 58,068 | 32,921 → 20,248 |
  | The fortress's own logs at the depot, unit-days | 57,201 → 58,538 | 47,106 → 47,954 | 23,092 → 18,450 |

  The bars and the seed moved where the change reached them: the bar store below at perils 2 and 4, the calm fortress's seed store at peril 0 (the bars there have no store below, and lay as before). The bought flux did not: on the change's trace of `three-years-p4-3` at shift 0 (run 47764817601) the flux store's six tiles stood empty to the end, promised to hauls of mined flux in the drifts 77 to 99 days old and never claimed, at the larder's priority too, behind the routine work nearer to every worker; the fuel store's 27 tiles the same, to logs and charcoal outdoors. The fortress's own stone and logs, returned from the depot, go to the surface stockpile, which the change left alone.
- **The largest loser, traced**: `three-years-p4-3` at shift 0, deaths 10 → 19, living 35 → 1, and its sweep job failed T-156's `gate walls built` witness (a gate wall down at the end with one dwarf left). Played again on both sides with the trace's new lines (`t909-trace`, 47764805518, and `t909-trace-change`, 47764817601, both read only: the same deaths, 10 and 19), which log every 100 ticks while a hostile party is on the map the dwarves outdoors with their jobs. The timelines parted by day 71 (bandits looted at the base, repelled with the change). The change's deaths came on day 153 (a raid of 18 under a hearth alert: 6 killed and 7 bled out, the soldiers on duty outdoors) and day 156 (an ambush of 7 on dwarves out at their needs), and two on day 317. No dwarf was outdoors on a haul to one of the raised stores while a party was on the map, on either side (the one haul at priority 5 outdoors went to the food stockpile, at that priority before this change). The rest of the change's deaths are the parted timeline. The failed witness is a fortress fallen to one dwarf ([T-918](../../work/T-918-gate-walls-witness-one-dwarf.md)).
- **Defence**, 8 seeds (run 47715251496): pass, 7.25 of 8 raids turned back and 6.13 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47715258483): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13.
- **CI** (run 47715267071 at `955e2010`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; the unit files of the stores (`t580`, `t642`, `t889`, `t901`, `t906`) and the new `test/unit/t909-depot-room.test.ts`, which fails without the change (`keepBarsBelow` and `SEED_STORE_CALM_DAY` do not exist; the seed store waits for the fortress to eat below).

## Follow-ups

- [T-915](../../work/T-915-waiting-haul-holds-slot.md): an open haul that nobody takes holds its stockpile slot for months.
- [T-916](../../work/T-916-surface-stockpile-not-found.md): the script misses its surface stockpile on six of the thirteen seeds where ambushes come.
- [T-917](../../work/T-917-drink-at-the-depot.md): the drink bought from the caravans lies at the depot, and the parties carry most of it off.
- [T-918](../../work/T-918-gate-walls-witness-one-dwarf.md): T-156's gate walls witness fails a fortress fallen to one dwarf.
