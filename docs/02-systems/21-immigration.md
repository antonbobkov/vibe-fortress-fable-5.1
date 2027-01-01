# 21 Immigration

**Owner:** `systems/immigration` · **Depends on:** [15-happiness-and-morale.md](15-happiness-and-morale.md), [13-items-and-storage.md](13-items-and-storage.md), [10-dwarves.md](10-dwarves.md), [20-trade-and-caravans.md](20-trade-and-caravans.md), [02-embark-and-loadout.md](02-embark-and-loadout.md)

## Purpose

Grow the fortress as a reward for keeping it happy and prosperous, in waves the player can anticipate and cap.

## Concepts

- **Wave**: a group of immigrants arriving together.
- **Eligibility**: the conditions checked at each season change.
- **Guaranteed waves**: the two small waves of year 1 that arrive regardless of mood, so a rough start does not strand the player at seven dwarves.
- **Population cap**: the player's limit.

## Rules

### Evaluation

On every `SeasonChanged` (the first evaluation is the change to summer of year 1):

1. If the fortress has no living dwarves, nothing happens (the game is ending).
2. A battle on the map or a raid still to come changes nothing here: the season is judged and its wave planned on its day, and the wave waits on the road (§ Arrival).
3. Guaranteed waves: at summer year 1 and autumn year 1, if `population < cap`, a wave of `GUARANTEED_SIZE_MIN..GUARANTEED_SIZE_MAX` arrives. These are "the cousins": their announcement says so.
4. Otherwise, eligible if all hold: `hallSpirit ≥ IMMIGRATION_SPIRIT_MIN` (`FEAST_WORD_SPIRIT` less in the spring after a great midwinter feast), unless the hall is below a founding party (`population < KIN_POPULATION`: a hall that has lost its own calls its kin whatever its spirit, so the grief of a lost fight does not shut out the help that would end it); `population < cap`; `wealth ≥ WEALTH_PER_WAVE × wavesSoFar` (each wave asks a little more renown than the last; `wealth` is 13's, the figure Stocks shows: goods the fortress holds and its buildings, so loot carried off the map lowers it; less what word of its fine rooms takes off, *Word of a fine room* below; nothing in the spring after a great midwinter feast, whose word lifts what is asked); not winter at temper ≥ 2 (the passes are closed). When eligible, a wave arrives with probability `IMMIGRATION_PERMILLE + reputation(mountainhome) × REP_PERMILLE_PER_POINT`; in the spring after a great midwinter feast (10 § The midwinter feast, `dwarves.feastWord`) it always arrives, and the roll is not asked. Whatever else keeps a wave away still does then (the cap, the spirit), and the season's line says which. The season's roll is drawn on a stream of its own, `21.roll.<year>.<season>`, seeded from the world seed, the year and the season alone (`seasonRoll`): the first draw of that stream, `int(0, 999)`, brings the wave when it is under the chance. It is never drawn on 21's stream, which plans the waves (§ Composition) and draws a different number of times for a wave of another size, so no earlier wave, skip or deferral moves a later season's roll, and two versions of the code meet the same roll in every season both of them evaluate (T-652). A deferred evaluation rolls its own season's roll on the day it is made.
5. `ImmigrationSkipped { reason }` is emitted when not eligible, so the panel can say why ("hall spirit below 55": the bar is said as its number, since `IMMIGRATION_SPIRIT_MIN` is no mood tier's edge). A skip for spirit also carries `spirit`, the hall spirit rounded down; while any of the dead linger (10 § The lingering) its line names them ("…, and they have heard who still walks here: Baldr Grimfoot and 3 more."). A skip for wealth also carries `wealth` (the fortress's, rounded) and `need` (`WEALTH_PER_WAVE × wavesSoFar`), which are kept as `lastSkipWealth` until the next skip or wave. A skip by the roll (`luck`) carries both too when the evaluation asked any wealth, and keeps nothing. A skip for the cap names it and the key: "the population cap of 80 is reached: [p] raises it".

**Word of a fine room.** People come to a hall that is spoken of. The best dining hall, the best hearth hall and the best room of any other kind (somebody's bedroom, a tomb) each lower the wealth that the next wave asks, when it is a room in order (14) and Grand (`ROOM_WORD`: 500) or Royal (1,500); never below nothing. It holds in every region and at every season, and only the bar moves: the chance and the size of a wave are as they were. A room smashed or stripped below Grand is no longer spoken of. After a great feast nothing is asked that spring in any case.

### Wave size

```
size = IMMIGRANT_BASE + floor(wealth / WEALTH_PER_IMMIGRANT) + (hallSpiritTierIndex − FINE_INDEX) × SPIRIT_SIZE_STEP + floor(reputation(mountainhome) / REP_PER_IMMIGRANT)
size = clamp(IMMIGRANT_BASE, min(WAVE_MAX, cap − population), size)
```

A wave to a hall below `KIN_POPULATION` is at least the dwarves it lacks of one, `min(KIN_POPULATION − population, cap − population)`.

with `hallSpiritTierIndex` 0..4 for Miserable..Ecstatic and `FINE_INDEX = 2`. A winter wave (temper 0–1) is halved. A wave in the spring after a great midwinter feast (10) is `FEAST_WORD_SIZE` larger, still within `WAVE_MAX` and the cap.

### Composition

1. Compute the fortress's *coverage*: for each key profession in the list (`miner`, `farmer`, `woodcutter_carpenter`, `mason`, `brewer`, `cook`, `smith`, `soldier`, `medic`, `hunter`, `mechanic`, `weaver`, `crafter`, `potter`, `gem_cutter`, `butcher`, `animal_trainer`, `leatherworker`), coverage is true if any adult dwarf has the profession's skill at ≥ `COVERAGE_SKILL`. Coverage is evaluated once, when the wave is planned. Each profession's skill and related secondary skill are authored skill ids: `miner` mining and pick, `farmer` farming and herbalism, `woodcutter_carpenter` woodcutting and carpentry, `mason` masonry and building, `brewer` brewing and farming, `cook` cooking and butchery, `smith` weaponsmithing and smelting, `soldier` axe and armor_use, `medic` medicine and herbalism, `hunter` hunting and crossbow, `mechanic` mechanics and building, `weaver` weaving and clothesmaking, `crafter` crafting and masonry, `potter` pottery and crafting, `gem_cutter` gem_cutting and crafting, `butcher` butchery and tanning, `animal_trainer` animal_training and animal_care, `leatherworker` leatherworking and tanning. The last six are the crafts whose main skill brings a workshop ([12](12-workshops-and-professions.md) § Studies, Brought: the craftsdwarf's, the kiln, the jeweler's, the butcher's, the kennel and the leatherworks), as the smith, the mechanic and the weaver bring the forge, the mechanic's and the loom; a secondary skill never reaches `CRAFT_KNOWN_LEVEL`, so it brings nothing.
2. Each immigrant's primary profession is drawn with weight `1 + (covered ? 0 : UNCOVERED_WEIGHT)`; with `PEASANT_PERMILLE` the immigrant is a `Settler` with no skills instead.
3. Skills: primary skill `rng.int(PRIMARY_MIN, PRIMARY_MAX)`, a related secondary skill `rng.int(1, 3)`. Attributes and personality rolled as in 02. Age `rng.int(EMBARK_AGE_MIN, EMBARK_AGE_MAX)`.
4. Families: with `FAMILY_PERMILLE` an immigrant comes with a spouse (another adult drawn the same way, the two are friends from the start and `spouse` in relationships) and `rng.int(0, CHILDREN_MAX)` children (age `rng.int(3, ADULT_AGE_YEARS − 1)`, children under the ordinary child rules of 10); family members count toward `size`. The wave plan keeps each child's parent by index.
5. Pets: with `PET_PERMILLE` a family brings a `dog` or `cat` (tame, pet of one member).
6. Equipment: clothing in all three slots; a tool for the profession (`pick` for a miner, `axe` for a woodcutter or carpenter, `crossbow` with `AMMO_FETCH` bolts for a hunter) if the fortress has fewer than `TOOL_STOCK_MIN` of that tool: a pick or an axe of `IMMIGRANT_TOOL_METAL`, a crossbow and its bolts of the first compatible material in registry order; nothing else.
7. Names from the names table; no duplicates with living dwarves, nor a first name one of them has while others are left ([`names.md`](../03-content/names.md)).

### Arrival

- Spawn at `nearestEdgeTo.mountainhome` (the site's `civEdges.mountainhome`, a land edge, 02 § Local map specification), one every `ARRIVAL_INTERVAL_TICKS`, with needs at 30, their work set (next point), no bedroom (14 auto-assigns daily).
- **Their work.** All labors are enabled, but `hunting` for an adult who is no `hunter` and has neither `crossbow` nor `bow` skill: the player turns it on. In a hall of `TRADES_FROM_ADULTS` (20) grown dwarves or more, those who came in the same wave not counted, a grown newcomer comes with less: the plain work (`hauling`, `cleaning`, `construction`, `farming`), every trade it knows (a level in a skill of the labor), and every trade nobody in the hall is good at. A trade that somebody there does with `SKILLED_LEVEL` (4, better than a Novice) and has on is off for it, so the cook goes on cooking and the smith smithing after a wave with no key pressed. `hunting` keeps its own rule. In a smaller hall every hand does everything. Whoever of the hall was there before keeps their labors, and what is left off so comes on again when the last good hand dies (11 § Labors, *Trades left to better hands*). A note after the arrival's line says it: "The newcomers do the plain work and the trades they know, and leave the rest to our better hands ([l])." The same goes for a guest or a traveller who stays.
- `ImmigrantsArrived { ids, count, children, guaranteed[, feast][, heard, heardTier, zoneId] }` (`feast`: word of a midwinter feast went round, and the line ends "They had heard of the feast."; `heard`: the finest room they had heard of when they set out, its zone type, tier and zone: "They had heard of the dining hall.", for a Royal one "The whole road talks of the dining hall, they say.", a bedroom by its owner, "… of Revna Ironvein's bedroom.", and both "They had heard of the feast, and of the dining hall."; never the guaranteed waves of Year 1, who come to their kin) (alert) is emitted once, after the last member of the wave has arrived: "Six dwarves have come to join the hall, two of them children." Everyone gets `immigrants_arrived`.
- New dwarves walk to the hearth hall (or the wagon) and then behave normally. Before each staggered arrival, validate the saved entry as a currently walkable entry tile connected to the hearth hall, or the wagon when there is no hall. Without either anchor, use the lowest-id living resident's tile. An isolated edge floor is not an entry, even if its terrain is otherwise walkable. Keep a valid planned tile; otherwise choose qualifying tiles on the same civilization edge in coordinate order with the ordinary arrival spread, checking every edge tile if no spread candidate qualifies.
- **Waiting for a raid (T-1609).** Nobody of a wave comes while there is something to wait for: a raid, a siege or bandits (`WAVE_WAITS_FOR`) on the map, an ambush that has sprung (18 § Stealth; a hidden one, which nobody knows of, holds nobody), or a raid, a siege or bandits the hall was warned of and that is still to come (18's `coming()`). A wave of which nobody has come yet says so once, `ImmigrantsWaiting { count, kind }` (alert): "Newcomers are on the road. They wait until the goblins have gone.", or "the bandits"; the population panel says it as long as they wait. They come when it is over, and at the latest `WAVE_WAIT_DAYS` (14) after they first waited, whatever is about, so nobody waits for ever. A wave that finds nobody alive in the hall by then turns back.
- **Hunters on the way (T-1834).** Before one of a wave comes, the ways from the edge to the hall are looked over for what hunts dwarves: a wild animal of an aggressive, dangerous kind (08 `huntsDwarves`), asleep or not, or a foe of no party that has shown itself, within `HUNTER_TILES` and `HUNTER_LEVELS` of a tile of the way under the open sky. They come by the edge tiles of their own side whose way is clear, else by those of the next side, in the order n, e, s, w. When no way is clear the wave waits, looks each hour, and says so once, `ImmigrantsWaiting { count, kind: hunters, species, n, days }` (alert): "Newcomers are on the road. 10 wolves are near their way in, and they wait for them to go, 3 days at most."; the kind named is the one there are most of, and the population panel says it while they wait. `HUNTER_WAIT_DAYS` after they first waited they come, whatever is about.
- A wave still arriving stops in the same way, and also from the arrival of any other announced party until `RaidEnded` leaves no battle; the rest of it arrives after. An ambush that springs on the wave's first arrivals holds the others at the edge.
- If that edge has no qualifying entry, keep the same planned wave queued and retry after `ARRIVAL_INTERVAL_TICKS`. After `WAVE_SHUT_OUT_TICKS` of finding no way in the wave says so, once: `ImmigrantsWaiting { count, kind: no_way }` (alert), "Newcomers are on the road, and find no way in: nothing leads from the edge of the map to your hall.", and the population panel says it while it is so. Later waves wait behind it. Do not spawn at an unreachable fallback or redraw the wave. A season evaluation that occurs while a wave is still pending waits and rechecks daily after that wave finishes. The saved next member and next-arrival tick preserve that wait and its continuation across load; recheck connectivity before spawning each remaining member.

### Population cap

`SetPopulationCap { n }` clamps to `20..200`; the population panel changes the cap by one per key press or click; default `POPULATION_CAP_DEFAULT`. A cap at or below the current population stops immigration (the panel says "Immigration paused by cap").

## State

- `wavesSoFar`, `guaranteedDone: [boolean, boolean]`, `lastWave: { tick, count }`, `deferredUntilTick`, `lastSkipReason`, `lastSkipWealth: { wealth, need }` (only after a skip for wealth; missing in older saves means none), the pending wave (its plan, the members already arrived, the tick of the next arrival and, once it has waited, since when, and for which hunters) and whether a battle holds it, which are saved so that the remaining arrivals resume after a load.
- **Saves with a visitor.** For a while somebody could come to the door who was no immigrant: a traveller snowed in, and guests (removed, `decisions.md` D-258). A save of that time may hold one, in the fields `traveller` and `guests`. They are read and never written. Whoever of them is on the map at the load, still of a `trader:<civ>` faction, is listed in `visitors: { ids, took? }` and sent off on the first tick after it: a thing of the hall's that one of them carries (`took`) is put down where they stand, what they wear and carry of their own goes with them, and they are gone, with no body, no `CreatureDied` and no thought. One on the road never arrives, a question that was open is closed, and nothing that was promised is paid or owed. What a visitor had already changed stays as it is: one who stayed is a dwarf of the hall, a place they marked is known, a body that kin took home is at rest, and a lull they bought stands in the raids' schedule. `visitors` is in the state only from such a load to that tick. The rest of such a save is read in the same way: a lingerer whose kin sat up with it goes at the next sunrise as one with a grave does (10), an evening the hall sat down to with a Thane is sat out and is no midwinter feast (10), a card that says somebody came as a guest or out of the snow says that they came, what the wordings remembered of visitors is dropped, and a line of the log keeps the words it had and opens nothing (24). The eleven thoughts of visitors keep their rows in `personality-and-thoughts.md`, so that a save's thoughts keep their numbers, and nobody is given one.
- Rng stream, which plans the waves and sizes the guaranteed ones. The season's roll (§ Evaluation) is derived, not saved: nothing of it is in the state or in the `rng` section.

## Interfaces

### Reader

- `immigration.cap()`, `immigration.wavesSoFar()`, `immigration.lastWave()`
- `immigration.eligibility(at?)` — `{ eligible, reasons: string[], guaranteed }` for the evaluation to come (a deferred one, or the next season's, as `wealthBar()` reads it), or for `at` (`{ season, year }`), computed from current readers for the panel; `guaranteed` when it is one of Year 1's guaranteed waves, which is eligible whatever the spirit, wealth or season
- `immigration.nextEvaluation()` — the next season name
- `immigration.waiting()` — `{ count, kind }` of the wave that waits on the road and the kind of party it waits for (`no_way`: a way in; `hunters`, with `species` and `n`: what hunts near it), or null
- `immigration.lastSkipReason()` — why the last wave was skipped, or null
- `immigration.wealthBar()` — `{ wealth, need }`: the fortress's wealth now and what the evaluation to come asks of it, `WEALTH_PER_WAVE × wavesSoFar` less what word of its fine rooms takes off (0 when it is one of Year 1's guaranteed waves, or the spring after a great midwinter feast)
- `immigration.heardOf()` — `{ zoneId, type, tier, less }[]`: the rooms newcomers have heard of, the finest first, and how much less wealth each makes them ask
- `immigration.spiritAsked()` — the hall spirit the evaluation to come asks: `IMMIGRATION_SPIRIT_MIN`, or `FEAST_WORD_SPIRIT` less in the spring after a great midwinter feast
- `immigration.feastWord()` — whether the evaluation to come is the spring after a great midwinter feast
- `immigration.waveToCome()` — how many the evaluation to come would bring if it brings a wave; null while it cannot, or for one of Year 1's guaranteed waves
- `immigration.lastSkipWealth()` — `{ wealth, need }` as they were at the last skip when it was for wealth, or null

### Commands

`SetPopulationCap { n }`.

### Events consumed

`SeasonChanged`, `DayPassed` (deferred checks), `RaidArrived`, `AmbushSprung`, `RaidEnded`.

### Events emitted

`ImmigrantsArrived`, `ImmigrantsWaiting { count, kind }` (`kind`: `raid`, `siege`, `bandits`, `ambush` or `no_way`), `ImmigrationSkipped { reason[, wealth, need, spirit, asked] }`.

### Registrations

Panel `population` (population, cap editor, hall spirit, eligibility reasons, last wave, next evaluation, a wave that waits); announcements: `ImmigrantsArrived` (alert), `ImmigrantsWaiting` (alert), `ImmigrationSkipped` (note, once per season). The `ImmigrantsArrived` line names a wave of up to `LOG_IMMIGRANT_NAMES` (24) dwarves, each with their best skill and its level (the highest, ties by the skill table's order; none at level 0) and a child as a child: "Vigga Pinegate (Farming 5), Ivar Coaleye (Woodcutting 3) and Ottar Brightfist have come to join the hall.", "Asa Forgehall (a child) has come to join the hall." A larger wave is counted and says where to see them: "6 dwarves have come to join the hall, 2 of them children. [u] lists them."

## Player-facing behavior

- The population panel is the explanation of why immigrants do or do not come.
- A skip for wealth names the bar and how far off it is: "No immigrants this season: the hall is not yet wealthy enough (4,100 of 6,000 ☼)." While the fortress's wealth is below what the evaluation to come asks, whatever else holds the wave back, the panel shows it under the eligibility line: "Next wave asks 6,000 ☼ of wealth (now 4,100 ☼)", the wealth being the figure Stocks shows. Its last skip for wealth keeps the figures it was made with, "Last skip: wealth (4,100 of 6,000 ☼)" (a skip from an older save reads "Last skip: wealth"). A hall that had what was asked and that the roll passed over is told so: "No immigrants this season: the hall is wealthy enough (6,120 of 6,000 ☼), but no one set out. They may come another season."; where no wealth was asked, "No immigrants this season: no one set out this time."
- Under it the panel says why less is asked, a line for each room: "Word of the Grand dining hall: 500 ☼ less", "Word of Revna Ironvein's Grand bedroom: 500 ☼ less"; in the spring after a great feast "Word of the feast: no wealth asked this spring, and a spirit of 50 will do" in their place, or, when nothing keeps the wave away, "Word of the feast: newcomers will come this spring, whatever the wealth".
- **More mouths.** While the evaluation to come can bring a wave, the panel says how many it would be and what they would live on: "About 4 would come. The food lasts 22 days for 19.", in the alert colour under `NEWCOMERS_FOOD_DAYS` (24). And `NEWCOMERS_FOOD_LEAD_DAYS` days before the season turns the log says it once, if the food is that short (alert): "Newcomers may come in Summer, about 4, and the stores hold 40 food: 8 days' eating for 19. Lay in more.", for a hall that would be over the least cap "Lay in more, or lower the cap: [p]." The guaranteed waves of Year 1 are not told of so.
- **Wealth fallen below the mark.** The log says once a winter, in its last `WEALTH_FELL_DAYS` days (24), that the hall's wealth is below what spring's wave asks when it has stood at that mark before, since the last wave: "The hall is worth 3,626 ☼ now, and newcomers ask 4,000 ☼: none will set out in spring unless it rises." (alert). It is looked at each `DayPassed`; a hall that never stood there, one at its cap, and one that spring asks no wealth of (a great feast) are told nothing.
- A skip for spirit names the bar and the spirit at the skip, rounded down: "No immigrants this season: hall spirit must reach 55 (now 54, Fine)." (`asked`, 50 after a great feast). The panel's hall spirit is rounded down too, so 55 never stands beside "below 55".
- Hints: "Immigrants come at the turn of the season when hall spirit is 55 or more" at the first skip for spirit (never for another reason), "Set a population cap in the population panel".

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `IMMIGRATION_SPIRIT_MIN` | 55 | upper Fine tier; a well-kept fortress settles here (balance.md) |
| `TRADES_FROM_ADULTS` | 20 | The grown dwarves from which a hall has better hands for a trade than a newcomer's (§ Arrival, *Their work*); a smaller one needs every hand for everything (*unmeasured*) |
| `KIN_POPULATION` | 7 | A founding party: a hall below it calls its kin whatever its spirit, and a wave makes it up to it (T-NEW kin-call; *unmeasured*) |
| `IMMIGRATION_PERMILLE` | 700 | Per eligible season. Measured: 2 to 3 waves a year in bot halls at every peril ([the unmeasured](../../reports/audits/2026-12-27-the-unmeasured.md)) |
| `REP_PERMILLE_PER_POINT` | 2 | *unmeasured* |
| `WEALTH_PER_WAVE` | 2000 | Marks per prior wave |
| `ROOM_WORD` | grand 500, royal 1500 | Marks less that a wave asks for a room of the tier (*unmeasured*) |
| `ROOM_WORD_HALLS` | dining_hall, hearth_hall | The rooms whose best is counted by itself; the best room of any other kind is the third |
| `GUARANTEED_SIZE_MIN` / `GUARANTEED_SIZE_MAX` | 2 / 4 | |
| `IMMIGRANT_BASE` | 2 | |
| `WEALTH_PER_IMMIGRANT` | 3000 | |
| `SPIRIT_SIZE_STEP` | 2 | |
| `REP_PER_IMMIGRANT` | 25 | *unmeasured* |
| `WAVE_MAX` | 12 | |
| `WAVE_WAITS_FOR` | raid, siege, bandits | The party kinds newcomers wait for, on the map or warned of (§ Arrival) |
| `WAVE_WAIT_DAYS` | 14 | The longest a wave waits on the road (§ Arrival). Measured: of 28 waves that waited most came within two days, the last after 8 ([the unmeasured](../../reports/audits/2026-12-27-the-unmeasured.md)) |
| `HUNTER_WAIT_DAYS` | 3 | The longest a wave waits for what hunts near its way in (§ Arrival, Hunters on the way; *unmeasured*) |
| `HUNTER_TILES` / `HUNTER_LEVELS` | 20 / 4 | How near the way in, on open ground, it counts (*unmeasured*) |
| `WAVE_SHUT_OUT_TICKS` | 600 | How long a wave finds no way in before it says so (§ Arrival) |
| `FEAST_WORD_SPIRIT` | 5 | Less spirit asked in the spring after a great midwinter feast, so that a feast to remember is not undone by a point (*unmeasured*) |
| `FEAST_WORD_SIZE` | 2 | Added to the size of the wave in the spring after a great midwinter feast (measured with a chance of 900 in place of a sure wave, T-1574, twelve halls an arm: 6.2 came with no feast, 9.1 after a great one, and no hall ran short of drink or food). That the wave is sure, against a chance of 900: 41 halls that the draw would have failed, each played both ways, had 10.4 dwarves more a season later [9.5 to 11.2] and 7.9 more after two years [5.4 to 10.7]; 13.6 units of food a dwarf less in that first season [8.6 to 21.8] and 4.5 less after two years [0.6 to 8.7]; deaths +0.3 a hall [−2.2 to +2.2] |
| `COVERAGE_SKILL` | 5 | *unmeasured* |
| `UNCOVERED_WEIGHT` | 2 | *unmeasured* |
| `PEASANT_PERMILLE` | 200 | *unmeasured* |
| `PRIMARY_MIN` / `PRIMARY_MAX` | 2 / 7 | *unmeasured* |
| `FAMILY_PERMILLE` | 300 | *unmeasured* |
| `CHILDREN_MAX` | 2 | *unmeasured* |
| `PET_PERMILLE` | 150 | *unmeasured* |
| `TOOL_STOCK_MIN` | 2 | *unmeasured* |
| `IMMIGRANT_TOOL_METAL` | `iron` | the ordinary tool, at the documented work times |
| `ARRIVAL_INTERVAL_TICKS` | 20 | *unmeasured* |

## Extension points

- Refugees after a fallen neighbor: a wave kind with different composition.
- Emigration when miserable: not planned (pillar 2); if added, it would be a wave with negative size and a warning season ahead.
