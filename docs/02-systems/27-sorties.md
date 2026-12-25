# 27 Sorties

**Owner:** `systems/sorties` · **Depends on:** [01-world-generation.md](01-world-generation.md), [18-threats-monsters-and-raids.md](18-threats-monsters-and-raids.md), [20-trade-and-caravans.md](20-trade-and-caravans.md), [24-ui-and-input.md](24-ui-and-input.md)

## Purpose

The hall raids too. Beyond the edge of the map lie places worth robbing: a cave of beasts with gems in its walls, a goblin camp with somebody's silver. This system knows where they are, who holds them, what lies in them and how much of that the hall has been told. The world stays off the map: a place is a line in a list until a party goes there.

## Concepts

| Term | Meaning |
|---|---|
| **Place** | A far site a hall may raid: a kind ([places.md](../03-content/places.md) § Kinds of place) in a region. A region has at most one of a kind. |
| **Key** | A place's name in the state and in events: `<kind>:<region id>`, `beast_cave:1432`. |
| **Grain** | A number from 0 to 999, drawn once for a place: how large it is among its kind. |
| **Strength** | How strong its holders are now, in points. A goblin is one, a bear near three. |
| **Reach** | `SORTIE_REACH` of land travel cost. The hall hears of nothing beyond it. |
| **Sortie** | A raid by the hall, in the code. The player never reads the word. |

## Rules

### The word

A player reads "raid" for both sides, so every text says whose: "goblin raid", "bandit raid", "our raid on Cinder Hole". The word before *raid* or *raids* is `goblin`, `bandit`, `{civ}` or `our`, and `strings:check` fails on a text where it is not. *Raider* says a hostile and stands alone. In the code a raid is 18's and a sortie is the hall's, and no id of this system holds the word raid.

### Places of a region

Whether a region holds a place, and which, is a function of the world's seed, the region and the content, as its signature animals are ([01](01-world-generation.md) § The signature set). Nothing of it is in the world's record, so a world made before a kind existed has its places when they are first asked for, and two halls on one world find the same.

1. The region's own stream, `hash(S, 'worldgen.places', region id)`, gives one roll of a thousand. Each kind that may lie in the region ([places.md](../03-content/places.md) § Where they lie) takes its `‰` of it in the table's order. A roll past them all: the region holds nothing.
2. The next draws are the grain and the name's two words.
3. Every kind takes part in the roll, built or not. A hall finds only the kinds whose `wave` is `PLACE_WAVE_BUILT` or lower. A later wave switched on therefore adds places and moves none.
4. No place lies in the sea, on a glacier or in a people's home region, and none that a hall hears of lies in its own.
5. All the places of a world are found at once, the first time one is asked for, since a name looks at the names about it: of two places within twice the reach of each other no two bear one name ([places.md](../03-content/places.md) § Names of places). It takes 3 to 6 ms, once a session.

**The nearest cave.** Where no beast cave lies in reach, the nearest region that could hold one and holds nothing holds one, the lowest id on a tie; where none in reach could, the nearest region that holds nothing. It is drawn on `hash(S, 'worldgen.places.near', region id)`. It is this hall's: another hall on that world, with a cave of its own nearer, may not find it. Only a hall with no other land about it, alone on its island, has none.

Travel cost is that of a region's distance to a people's home: 1 a region, 2 into mountain or alpine, over the four sides, never over the sea ([01](01-world-generation.md) § Travel). A place lies `SORTIE_DAYS_PER_COST` days off for each point.

Measured over 24 worlds and 6,268 halls (every fifth region of ten small, ten standard and four large worlds), by all kinds and at `PLACE_WAVE_BUILT` 1:

| | small | standard | large |
|---|---|---|---|
| beast caves in reach, mean (median) | 1.9 (2) | 3.3 (3) | 3.4 (3) |
| travel to the nearest cave, median, one in ten farther than | 4, 10 | 5, 10 | 5, 10 |
| halls whose only cave is the rule's | 27% | 14% | 11% |
| halls with no cave, nearly all alone on an island | 5% | 0.2% | 0 |
| all kinds in reach, median (one in ten below, above) | 3 (1, 7) | 7 (2, 13) | 6 (2, 14) |
| bandit camps, goblin camps in reach, mean | 0.2, 0.7 | 0.7, 1.7 | 0.6, 1.5 |
| barrow fields, settlements, holds in reach, mean | 0.6, 0.1, 0 | 1.2, 0.4, 0.1 | 1.6, 0.1, 0 |

### Strength

`strength = min(max, base + ⌊grain × spread / 1000⌋ + ⌊years × a year⌋)`, by the kind's row ([places.md](../03-content/places.md) § How strong). `years` is the calendar's year, 1 in Year 1. The strength without the years is what the place was *found* with, and its goods go by that.

Who the points are is § Who holds them of the content. The plain numbers come first, then the shares of what they left, then the rest; an `on top` row is besides. Gear is of the tier of the place's region, its peril up to 3 ([18](18-threats-monsters-and-raids.md) § Hostile gear).

### Beasts of a cave

One species holds a cave, drawn once on `hash(S, 'places.holders', region id)` by weight:

- each `wild`, `aggressive`, walking species of the region's biome, at its weight there. A later animal only where the region has it, and none that a trait of the region bans;
- `cave_crawler` at `CAVE_CRAWLER_WEIGHT`, where the region's deepness is `CAVE_CRAWLER_DEEPNESS` or more, and alone where nothing else lives.

A point is a beast of `CAVE_BEAST_SIZE`, so there are `strength × CAVE_BEAST_SIZE / size` of them to the nearest whole, a size under `CAVE_BEAST_LEAST` counted as that. At strength 5: five crawlers, six wolves, four wargs, two bears. There is always at least one. A crawlers' cave of grain `CAVE_SPIDER_GRAIN` or more has one giant cave spider besides.

### What a place holds

Drawn once, when the hall first hears of the place, on `hash(S, 'places.holds', region id, kind)`. Every row of the kind takes three draws, its chance, its choice and its count, whether it holds or not, so a change of one row moves no other. A range of counts grows with the found strength, `⌊count × found / base⌋`; a single count does not. What a rock bears follows the geology's layers: gems by their host stones, flux by the flux stones among them.

Distance adds nothing to the goods. It is paid in days.

### What the hall knows

A hall knows nothing of a place until it is told, and what it knows only grows.

| State | How | What it is told |
|---|---|---|
| `rumoured` | traders' talk | what a rumour calls the kind ("a cave"), how far and which way |
| `known` | more talk | its name and kind, who holds it and about how many (18's few, band, horde; one alone is one), and the `PLACE_KNOWN_GOODS` dearest of its goods |
| `scouted` | the hall's scouts | the count of its holders on the day they looked, and all its goods with their counts |

**Traders' talk.** When a caravan reaches a depot, its people, if their standing is `PLACE_TALK_MIN_STANDING` or more, tell of the nearest place in reach that the hall has not heard of. When there is none left they tell more of the nearest rumour, which is then known. A people says nothing of its own settlements. One piece of news a caravan, and no draw.

**A scouts' report** gives the count for `SCOUT_FRESH_DAYS`. After that the place still counts as scouted, its goods as they saw them, but of its holders only about how many. A second look makes it fresh again.

A place heard of is written down as it was that day: its region, grain, name, beast and goods. No later change of the tables, and no kind switched on, changes a place a hall has been told of.

### The fight

A raid is fought on a small map by the rules of [16](16-combat.md), [17](17-health-and-medicine.md) and [18](18-threats-monsters-and-raids.md), with the dwarves who went and what they wore. It is a pure function of its record (`PocketInput`): worked out again from the record it is the same fight. What follows is only where they go and when, what wakes whom, and what they carry off.

**The hour.** A storm goes in at 6, when what hunts by day is up and what hunts by night (`nocturnal`, and every beast of the caverns) is asleep. A sneak goes in when the holders sleep: at 6 where all of them sleep by day, else at 22.

**The cave.** An open hillside in the south, where the party comes on. Ramps lead down into a mouth, a bent passage to a fore chamber, and from it to a second chamber and, in half the caves, a third. The holders lie about the middle of one of the inner chambers with the heap of bones behind them, never the fore chamber. What the rock bears shows in the walls of the deepest chamber. Under a volcano a ramp goes down from there to a low chamber with a pool of magma that does not move, and the newts sit by it. The ground is drawn on `hash(place's seed, 'places.ground')`: the same cave on every visit.

**Going in.** The party gathers before the mouth, in the fore chamber and at the holders' door, and goes on when all who can are within `GATHER_TILES` or the first have waited `GATHER_TICKS`. Hands and animals wait at the camp before the mouth. When a fighter has a foe the party goes in, whether all are gathered or not. With nobody in reach for `SEARCH_TICKS` it goes to the nearest holder left.

**Sleepers.** Every `LISTEN_TICKS` a sleeper listens to each dwarf awake on its level, and wakes with the chance `loud × (R + 1 − d) / R` in a thousand, for a distance `d` (at least 1) up to `R`.

| | loud | R |
|---|---|---|
| a dwarf in cloth or leather | `LOUD_SOFT` | `HEAR_TILES` |
| one with a metal shield or any metal armour | `LOUD_METAL` | `HEAR_TILES` |
| any dwarf in a fight or a retreat | `LOUD_FIGHT` | `UPROAR_TILES` |

It sees nothing while it sleeps, and one that is struck wakes. The draws are the fight's own (`hash(fight's seed, 'party')`).

**A sneak.** Nobody strikes a sleeper. Each fighter takes one load: of what the order names, while any of it lies loose, else of what is worth the most for its weight. Then he goes out to the camp. Nothing is broken out of the rock and no beast is cut up. The first holder to wake wakes all the rest. Then all loads are set down, everybody comes in, and it goes on as a fight.

**Turning back.** The order says at how many down or dead the party turns: at the first, a third, half, or never. It turns in any case at `POCKET_TURN_TICKS`. Then:

1. All loads are set down. The nearest free comrade goes to each who lies there, stops the worst of his bleeding and takes him up (`LIFT_TICKS`). The others stand over them.
2. When all are taken up, nobody is free, or `STAND_OVER_TICKS` have passed, everybody walks for the edge at once. Those with empty hands keep behind those who carry. They strike what is beside them and stop for nothing. One who falls on the way is gone back for.
3. A beast follows as far as `DEN_LEASH` from its lair, then goes back to it. It does not follow over the land.

Who cannot be taken up is left, and the result says why: `beset` (a holder stands over him), `no_arms`, or `time` (the fight's last tick, `POCKET_MAX_TICKS`). A foe that was at a fallen dwarf goes for the one who carries him.

**When no holder stands.** The party stays until all is done or until `TAKE_UNTIL`, in this order:

1. The bleeding of comrades is stopped: by the medic, who also binds and cleans the wounds (`BIND_TICKS`), or without one by whoever is nearest (`STANCH_TICKS`).
2. Those who cannot walk are carried to the camp.
3. The hall's own things that lie there are picked up, artifacts first, and its dead.
4. Goods, as the order names them and then by worth for their weight. Last the beasts are cut up (`PRODUCT_TAKE_TICKS`): what [09](09-hunting-gathering-fishing.md) § Butchery gives, less the meat and the fat.

Then everybody living goes home together, on somebody's back if he must.

**Loads.** A dwarf carries `CARRY_DWARF` in weight besides his kit, or one thing alone whatever it weighs. One who is hurt enough to be a patient carries nothing. An animal has room as its order says and is loaded at the camp. Of what the rock holds a third (`ROCK_LOOSE_PERCENT`, at least one) lies loose. A miner breaks out the rest while anybody has room, one in `ROCK_TAKE_TICKS`. A beast that does not fight, an ember newt, comes alive in a cage: one to a cage, `CAGE_TICKS` to catch, half with a handler, and the weight of its cage. Without a cage it stays.

**The medic** waits at the camp, and goes in to one who lies bleeding when no holder that is up is within five tiles of him.

Nobody bleeds to death on the road: who comes away has his bleeding stopped, and his wounds bound if a medic came away too.

**Moments.** The fight writes down what a tale needs, with its tick: they go in, the first holder wakes and by whom, all are up, a sneak is seen, first blood, who falls and who dies by whom, each holder killed, a people breaking, the ground held, who is bound and who taken up, turning back, the three best goods taken, and how many came away.

**The odds, measured.** Fights won of twelve, and dwarves dead or left behind in a raid. 48 fights a cell over caves of wolves, crawlers, bears and wargs, turning back at a third, one in four of the party with a crossbow, no hands along. Green is Novice, trained Skilled.

| a storm, by the cave's strength | 1 | 3 | 5 | 7 | 9 |
|---|---|---|---|---|---|
| 4 green, leather | 12 · 0.0 | 11 · 0.3 | 6 · 1.0 | 3 · 1.4 | 0 · 1.9 |
| 4 trained, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.3 | 11 · 0.6 | 5 · 1.2 |
| 4 green, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.2 | 12 · 0.4 | 9 · 0.7 |
| 4 trained, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 |
| 7 green, leather | 12 · 0.0 | 12 · 0.3 | 12 · 1.0 | 8 · 1.7 | 6 · 2.1 |
| 7 trained, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.2 | 12 · 0.7 | 12 · 0.9 |
| 7 green, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.1 | 12 · 0.5 |
| 7 trained, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 |
| 12 green, leather | 12 · 0.0 | 12 · 0.1 | 12 · 0.4 | 12 · 0.9 | 12 · 1.6 |
| 12 trained, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.3 |
| 12 green, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.2 |

Four or more in steel, and twelve trained in iron, lose 0.1 or less at any strength.

| a sneak: unseen in a hundred, and lost | 1 | 3 | 5 | 7 | 9 |
|---|---|---|---|---|---|
| 4 green, leather | 93 · 0.0 | 89 · 0.1 | 77 · 0.3 | 62 · 0.8 | 68 · 0.9 |
| 7 green, leather | 89 · 0.0 | 85 · 0.0 | 68 · 0.3 | 37 · 1.2 | 50 · 1.5 |
| 7 trained, leather | 91 · 0.0 | 83 · 0.0 | 77 · 0.1 | 45 · 0.1 | 62 · 0.4 |
| 4 green, iron | 64 · 0.0 | 60 · 0.0 | 45 · 0.1 | 33 · 0.2 | 37 · 0.4 |
| 7 green, iron | 64 · 0.0 | 41 · 0.0 | 25 · 0.0 | 14 · 0.0 | 22 · 0.2 |

The order to turn back, for green dwarves in leather against crawlers (24 fights a cell; dead or left):

| | at the first | a third | half | never |
|---|---|---|---|---|
| 4 at strength 7 | 1.0 | 1.8 | 1.8 | 3.7 |
| 7 at strength 7 | 0.9 | 2.3 | 2.4 | 2.8 |
| 7 at strength 9 | 0.6 | 2.5 | 3.5 | 4.6 |

Seven in iron with a miner, a medic and two mules bring home 130 to 170 ☼ of plain goods from a cave they storm. Four in leather who slip out of the same cave unseen bring 28 ☼.

### The reckoning

While the player makes up an order, the fight it would come to is fought beforehand on other seeds, and the send screen counts how those trials ended. A trial is the rule of the real fight, from the same record: the party as it stands, the orders as set, the place as the hall knows it. Only its seed is its own: the real fight's is `<world seed>|sortie.fight|<place>|<visit>`, a trial's `<world seed>|sortie.trial|<place>|<visit>|<k>`. So the reckoning is as true as the rules are, and it never tells how this fight will go.

- **How many.** After `TRIAL_FIGHTS` the odds are worth reading, and until then the screen says that it is trying. The trials go on to `TRIAL_FIGHTS_MOST` while the screen stays on the order: twelve cannot tell a safe raid from one that is lost one time in fifteen.
- **What it knows.** Of a place that scouts have just looked over, who holds it and all its goods. Of any other, only what the hall was told: each trial draws who holds it from all that a place of that kind may be and that fits the words ("a band of wolves"), each grain as likely as another, and only the goods the hall has heard of lie there. The screen then says "about", and names what may come home without a count.
- **What it says.** How many were won (a sneak that slipped out with a load, and a place found empty, count as won), turned back and lost. How many were struck down, the usual count and the most in any trial. What came home in at least half of them. And whatever the trials say, the worst case: how many dwarves and animals go, what they wear and carry is worth, and how many grown dwarves stay.
- **What it cannot tell, it says too.** With no trial lost: "None was lost. A chance under one in 16 may not show." A greater chance than that would have shown a loss 19 times in 20 (`lossAtMost`; one in 4 after twelve trials). A clean count is never shown without it, and never as a certainty; nor does it say that one in 16 *is* lost, which of a safe raid is as untrue.
- **Asked twice.** When one trial in `ODDS_ASKED_ONE_IN` or more was lost, the odds are asked once more before the party goes.
- **What it never says.** Who falls, where a thing lies, or anything of a place the hall has not been told.

It is the screen's alone: in no save and no command, and it draws on no stream of the hall. An order must stand still for `TRIAL_PAUSE_MS` before its trials start; another order drops them, and one looked at before is as it was left until the screen closes. The trials run on threads of their own ([architecture](../01-architecture/architecture-overview.md) § Extension points).

## State

```ts
interface SortiesState {         // system 27's serialize(); schemas/system-state.md
  stateVersion: 1;
  places?: HeardPlace[];         // in the order they were heard of; absent: none
}
interface HeardPlace {
  kind: string; region: number; grain: number; name: string;
  travel: number;                // land travel cost from the hall
  beast?: string;                // a cave's species
  goods: { what: string; good?: string; material?: string; count: number; on: string }[];
  known: 'rumoured' | 'known' | 'scouted';
  learned: Tick; from: 'traders' | 'scouts'; civ?: Civ;
  scouted?: Tick;                // when scouts last looked it over
}
```

The system: `SortiesSystem` in `src/systems/sorties/index.ts`, `id '27'`, `order 27`, cadence 1, phase 0, last in `HeadlessGame.standardSystems`. Its tick does nothing. It is given the world's map (`HeadlessOptions.worldMap`, which a save carries) and the hall's region. A game without a world, a test fixture or a playground, has no places.

## Interfaces

The `interface:check` script compares this section with the code.

### Reader

- `sorties.seen()` — what the hall may be told of every place it has heard of, the nearest first: the state, the days and the way, and by the state the name, the holders and the goods; `sorties.seenPlace(key)` — the same of one. A panel reads these and nothing else.
- `sorties.places()` — the places heard of as they truly are, the nearest first, for the fight, the loot and the estimate; `sorties.place(key)` — one of them
- `sorties.choices()` — what may be sent now: the squads with who of them can go and why the rest cannot, the hands, the scouts, the animals that carry
- `sorties.check(order)` — what is said of an order before it is given: every reason it would be refused with its numbers, what it owes a second yes for, who goes, the days, the supplies counted, the room, the kit's worth. `SendSortie` asks the same and refuses with the first
- `sorties.current()` — the raid that is not over, as the hall knows it; `sorties.sent()` — every one, the oldest first; `sorties.awayAt(id)` — where one who is off the map is, and until when
- `sorties.strength(key)` — its strength now; `sorties.holders(key)` — who holds it now, by species

- `sorties.guesses(key)` — who may hold a place by all the hall has been told, each as likely as the next, for the trial fights

Besides the reader, `@systems/sorties` exports the plain functions these are made of: `placesInReach`, `drawnPlaces`, `placeStrength`, `foundStrength`, `placeHolders`, `placeTier`, `caveBeast` and `drawHolds`. The system's method `learn`, of a place, a state and who told of it, is the one way a hall learns of a place.

### Commands

`SendSortie { place, way, squads[], members[], hands[], beasts[], first[], turnBack, confirmed[] }`, `CancelSortie { sortieId }`.

### Events consumed

`CaravanAtDepot` (traders' talk).

### Events emitted

`PlaceLearned { place, kind, known, from, civ? }`.

### Registrations

Panel `sorties` ("Our raids", `[r]`); announcement `PlaceLearned` (note, category `abroad`, a line for each state).

## Player-facing behavior

- **Log.** "The Hillfolk traders speak of a cave, 3 days to the north-west: [r]."; "The Wildwood traders tell of Cinder Hole, a beast cave, 3 days to the north-west, held by a band of wolves: [r].".
- **Our raids** (`[r]`; [`ui-screens/panels.md`](../04-implementation/ui-screens/panels.md) § Our raids): who is out and when they are due, the places heard of with what the hall lacks, how the last raids went.
- **The far map** (`[w]` there; [`ui-screens/menus-and-world.md`](../04-implementation/ui-screens/menus-and-world.md) § Far places): the same places on the land about the hall, with the road to the chosen one.
- **The send screen** (`Enter` or `[s]` in either; § Sending a raid there): the order, what is said of it before it is given, the trial fights, the worst case, the reasons it would be refused, the confirmations.

## Tuning constants

They are in `src/systems/sorties/constants.ts`.

| Constant | Value | Unit | Note |
|---|---|---|---|
| `PLACE_WAVE_BUILT` | 1 | wave | the kinds a hall may find; 1 is beast caves alone |
| `SORTIE_REACH` | 12 | travel cost | some 160 regions on a standard world |
| `SORTIE_DAYS_PER_COST` | 1 | days | one way |
| `SCOUT_FRESH_DAYS` | 28 | days | a season |
| `PLACE_TALK_MIN_STANDING` | 0 | standing | |
| `PLACE_KNOWN_GOODS` | 3 | goods | |
| `CAVE_CRAWLER_DEEPNESS` | 140 | deepness | |
| `CAVE_CRAWLER_WEIGHT` | 30 | weight | a third of the caves are crawlers' |
| `CAVE_SPIDER_GRAIN` | 700 | grain | three crawlers' caves in ten |
| `CAVE_BEAST_SIZE` | 45 | size | a cave crawler's |
| `CAVE_BEAST_LEAST` | 35 | size | a wolf's |

Those of the fight are in `src/systems/sorties/fight.ts`.

| Constant | Value | Unit | Note |
|---|---|---|---|
| `GATHER_TILES`, `GATHER_TICKS` | 4, 120 | tiles, ticks | |
| `SEARCH_TICKS` | 100 | ticks | |
| `LISTEN_TICKS` | 10 | ticks | 08's |
| `HEAR_TILES`, `UPROAR_TILES` | 4, 12 | tiles | |
| `LOUD_SOFT`, `LOUD_METAL`, `LOUD_FIGHT` | 6, 20, 400 | ‰ a listen | leather to metal as in 08 (30 to 100) |
| `DEN_LEASH` | 14 | tiles | at 7 a retreat cost nothing |
| `LIFT_TICKS`, `STANCH_TICKS`, `BIND_TICKS` | 20, 30, 20 | ticks | a fallen dwarf bleeds out in 50 to 100 |
| `STAND_OVER_TICKS` | 150 | ticks | |
| `TAKE_UNTIL` | 1700 | tick of the fight | |
| `CARRY_DWARF` | 6 | weight | |
| `TAKE_TICKS`, `ROCK_TAKE_TICKS`, `PRODUCT_TAKE_TICKS`, `CAGE_TICKS` | 10, 50, 100, 60 | ticks | |
| `ROCK_LOOSE_PERCENT` | 33 | % | |

Those of the reckoning are the app's and the core's (`src/core/reckoning.ts`, `src/app/trial-runner.ts`, `src/app/fight-runner.ts`):

| Constant | Value | Unit | Note |
|---|---|---|---|
| `TRIAL_FIGHTS` | 12 | fights | the odds are shown from here on |
| `TRIAL_FIGHTS_MOST` | 48 | fights | |
| `ODDS_ASKED_ONE_IN` | 3 | one trial in | |
| `TRIAL_PAUSE_MS` | 250 | ms | |
| `FIGHT_SEATS_MAX` | 2 | threads | a third gains nothing on four cores |
| `FIGHT_FRAME_MS` | 8 | ms a frame | where there are no threads |

## Acceptance

`test/unit/sorties/t1653-send.test.ts` and `t1653-far-map.test.ts`: the panel, the far map and the send screen in both modes; a raid is sent with the keys alone.

`test/unit/sorties/t1646-places.test.ts`: every hall has a cave in reach, two halls on one world find the same places, a later wave moves none, a trader's talk makes a rumour and then more of it, a view holds nothing the hall was not told, a save keeps it all.

`test/unit/sorties/t1649-cave-fight.test.ts`: a cave is the same ground every time and all of it can be reached, a sneak nobody hears strikes no blow, one that is heard meets them all, turning back saves lives, the takings and what is left add up. `test/unit/t1645-pocket.test.ts`: a fight is the same however it is worked out, and leaves no trace in the hall.

## Extension points

A new kind is rows in [places.md](../03-content/places.md): its lie, strength, holders, ground and goods. A sort of good that is no item or animal needs a rule where the loot is made.
