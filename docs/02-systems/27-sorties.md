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

**The camp.** Bandits and goblins camp alike: open ground, and on it a ring of stakes, 20 × 16, with two gaps and no gate, one gap three tiles wide and one of a single tile, one in the south and one in a side. Inside are a fire in the middle, a tent with the hoard, a pen in a corner, a cage, and four to six tents of hide to sleep in, open to the fire. Stakes and the backs of tents stop sight. The place's seed says which hand it lies to, which gap is the wide one and where the tents stand (`src/systems/sorties/ground-camp.ts`). A storm makes for the wide gap and fights the first holder it sees on the way; a sneak comes by the narrow one.

**Going in.** The party gathers before the mouth, in the fore chamber and at the holders' door, and goes on when all who can are within `GATHER_TILES` or the first have waited `GATHER_TICKS`. Hands and animals wait at the camp before the mouth. When a fighter has a foe the party goes in, whether all are gathered or not. With nobody in reach for `SEARCH_TICKS` it goes to the nearest holder left.

**Sleepers.** Every `LISTEN_TICKS` a sleeper listens to each dwarf awake on its level, and wakes with the chance `loud × (R + 1 − d) / R` in a thousand, for a distance `d` (at least 1) up to `R`.

| | loud | R |
|---|---|---|
| a dwarf in cloth or leather | `LOUD_SOFT` | `HEAR_TILES` |
| one with a metal shield or any metal armour | `LOUD_METAL` | `HEAR_TILES` |
| any dwarf in a fight or a retreat | `LOUD_FIGHT` | `UPROAR_TILES` |

It sees nothing while it sleeps, and one that is struck wakes. The draws are the fight's own (`hash(fight's seed, 'party')`).

**A sneak.** Nobody strikes a sleeper. Each fighter takes one load: of what the order names, while any of it lies loose, else of what is worth the most for its weight. Then he goes out to the camp. Nothing is broken out of the rock and no beast is cut up. The first holder to wake wakes all the rest. Then all loads are set down, everybody comes in, and it goes on as a fight.

**A people at home.** Bandits and goblins are a party of 18's in the state `garrison`, with the morale of their kind ([places.md](../03-content/places.md) § Strength) and the gear of 18 § Hostile gear for the region's peril (at least 1), the captain's a tier above. Morale, nerve, breaking and the run for the far edge are 18's. Of their own they have this:

- **Hours.** Two (`CAMP_WATCH`, never more than half of them, and hand-to-hand fighters) stand in the gaps at all hours. By day the rest sit by the fire; by night they sleep in the tents. Where they are wary nobody sleeps.
- **Posts.** Each has a post and goes for a foe he sees within `GARRISON_LEASH` of it, then back. They follow nobody over the land.
- **The alarm.** The first to see one of the party calls the others. Those who fight hand to hand take their posts within the gap the party is nearest to; captain, archers and hexer stay by the fire.
- **Prisoners.** They want them alive. Nobody strikes one who has fallen. One of them who has no foe beside him and is within eight tiles goes to him, stops his bleeding, binds him (`SEIZE_TICKS`) and drags him to the cage. A blow makes him leave off. Whoever is bound is out of the fight and counts as lost for the order to turn back.

**The watch.** Before the alarm one on watch, and at a wary camp everybody, sees by night only `WATCH_TILES` far. Every `LOOK_TICKS` he looks at each dwarf in sight, and makes one out with the chance `shows × (R + 1 − d) / R` in a thousand: `SEEN_SOFT` for one in cloth or leather, `SEEN_METAL` for one in metal, which gleams. Now and then one on watch has fallen asleep at his post (`WATCH_DOZES`), but not where they are wary. Sleepers in their tents listen as beasts do. After the alarm each sleeper is on his feet in `RISE_TICKS`; a beast is up at once.

**The captive.** A camp may hold one, a man of the Hillfolk or a dwarf, drawn on the place's seed (`CAPTIVE_DWARF_PERMILLE`); the hall's own who were taken there earlier sit with him. A party that wins lets everybody out (`FREE_TICKS`). A sneak does it if its order names `captive`. The freed walk with the party and come home if anybody of it does.

**Turning back.** The order says at how many down or dead the party turns: at the first, a third, half, or never. It turns in any case at `POCKET_TURN_TICKS`. Then:

1. All loads are set down. The nearest free comrade goes to each who lies there, stops the worst of his bleeding and takes him up (`LIFT_TICKS`). The others stand over them.
2. When all are taken up, nobody is free, or `STAND_OVER_TICKS` have passed, everybody walks for the edge at once. Those with empty hands keep behind those who carry. They strike what is beside them and stop for nothing. One who falls on the way is gone back for.
3. If the people break while the party is leaving, whoever is still on the ground turns round and takes it. Nobody turns his back on a people that runs, whatever his losses.
4. A beast follows as far as `DEN_LEASH` from its lair, then goes back to it. It does not follow over the land.

Who cannot be taken up is left. Beasts kill him in the end (`left`); a people keeps him (`taken`), and the result has him as he is then, his cage and what he had on. It says why he was not brought away: `beset` (a holder stands over him), `no_arms`, or `time` (the fight's last tick, `POCKET_MAX_TICKS`). A foe that was at a fallen dwarf goes for the one who carries him.

**When no holder stands.** The party stays until all is done or until `TAKE_UNTIL`, in this order:

1. The bleeding of comrades is stopped: by the medic, who also binds and cleans the wounds (`BIND_TICKS`), or without one by whoever is nearest (`STANCH_TICKS`).
2. Those who cannot walk are carried to the camp, and captives are let out. Dwarves whom a people had bound are free the moment no holder stands.
3. The hall's own things that lie there are picked up, artifacts first, and its dead.
4. The arms of fallen goblins are laid out (`STRIP_TICKS` each).
5. Goods and arms, as the order names them and then by worth for their weight. Last the beasts are cut up (`PRODUCT_TAKE_TICKS`): what [09](09-hunting-gathering-fishing.md) § Butchery gives, less the meat and the fat.

Then everybody living goes home together, on somebody's back if he must.

**Loads.** A dwarf carries `CARRY_DWARF` in weight besides his kit, or one thing alone whatever it weighs. One who is hurt enough to be a patient carries half as much. An animal has room as its order says and is loaded at the camp. Of what the rock holds a third (`ROCK_LOOSE_PERCENT`, at least one) lies loose. A miner breaks out the rest while anybody has room, one in `ROCK_TAKE_TICKS`. A beast that does not fight, an ember newt, comes alive in a cage: one to a cage, `CAGE_TICKS` to catch, half with a handler, and the weight of its cage. Without a cage it stays. What stands in a pen walks home behind a handler (`LEAD_TICKS` a halter), weighs nothing, and stays where there is none.

**Goods a rule makes.** `arms` is what each fallen goblin wore, of its own metal and quality; a captain's is fine, and a hexer's wand keeps its stone. `stolen` is goods of the Hillfolk's and the Mountainhome's wagons, drawn on the place's seed up to that worth: nothing alive, raw, rare or heavy. Of `remains` the count of such a row is the ☼ still there.

**The medic** waits at the camp, and goes in to one who lies bleeding when no holder that is up is within five tiles of him.

Nobody bleeds to death on the road: who comes away has his bleeding stopped, and his wounds bound if a medic came away too.

**Moments.** The fight writes down what a tale needs, with its tick: they go in, the first holder wakes and by whom, all are up, a sneak is seen, first blood, who falls and who dies by whom, each holder killed, a watch asleep, the alarm, who is bound by a people and who is let out, a people breaking, the ground held, who is bound and who taken up, turning back, the three best goods taken, and how many came away.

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

**The odds at a camp, measured.** 24 fights a cell at peril 2, otherwise as above. In each cell: fights won of twelve, dead, taken.

| goblins, stormed | 6 | 8 | 10 | 13 | 16 |
|---|---|---|---|---|---|
| 4 green, leather | 3 · 0.7 · 0.6 | 0 · 0.8 · 0.7 | 0 · 0.4 · 1.1 | 0 · 0.5 · 0.9 | 0 · 0.5 · 1.0 |
| 4 green, iron | 8 · 0.5 · 0.2 | 4 · 0.7 · 0.5 | 1 · 0.6 · 0.7 | 0 · 0.2 · 0.9 | 0 · 0.3 · 0.9 |
| 4 green, steel | 12 · 0.2 · 0.0 | 6 · 0.8 · 0.3 | 5 · 0.4 · 1.0 | 1 · 0.3 · 0.7 | 0 · 0.3 · 0.8 |
| 4 trained, leather | 12 · 0.6 · 0.0 | 10 · 1.0 · 0.0 | 6 · 0.7 · 0.4 | 0 · 0.5 · 0.6 | 0 · 0.6 · 0.7 |
| 4 trained, iron | 12 · 0.4 · 0.0 | 12 · 0.5 · 0.0 | 11 · 0.4 · 0.2 | 6 · 0.7 · 0.3 | 4 · 0.6 · 0.5 |
| 4 trained, steel | 12 · 0.0 · 0.0 | 12 · 0.2 · 0.0 | 11 · 0.4 · 0.0 | 10 · 0.5 · 0.1 | 10 · 0.6 · 0.3 |
| 7 green, leather | 10 · 1.3 · 0.2 | 8 · 1.6 · 0.2 | 6 · 1.3 · 0.7 | 0 · 1.0 · 1.2 | 0 · 1.1 · 1.1 |
| 7 green, iron | 12 · 0.7 · 0.0 | 11 · 1.3 · 0.1 | 8 · 1.2 · 0.5 | 1 · 1.0 · 1.2 | 2 · 1.1 · 1.1 |
| 7 green, steel | 12 · 0.5 · 0.0 | 12 · 0.7 · 0.1 | 12 · 0.8 · 0.1 | 6 · 0.9 · 0.9 | 4 · 0.8 · 1.1 |
| 7 trained, leather | 12 · 0.4 · 0.0 | 12 · 0.8 · 0.0 | 12 · 1.0 · 0.0 | 10 · 1.3 · 0.1 | 4 · 1.4 · 0.7 |
| 7 trained, iron | 12 · 0.0 · 0.0 | 12 · 0.5 · 0.0 | 12 · 0.5 · 0.0 | 12 · 1.1 · 0.0 | 10 · 1.0 · 0.2 |
| 7 trained, steel | 12 · 0.0 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.4 · 0.1 | 12 · 0.7 · 0.0 |
| 12 green, leather | 12 · 1.2 · 0.0 | 12 · 1.8 · 0.1 | 10 · 2.0 · 0.4 | 6 · 1.9 · 0.9 | 0 · 1.9 · 1.6 |
| 12 green, iron | 12 · 0.5 · 0.0 | 12 · 0.8 · 0.0 | 12 · 1.0 · 0.0 | 10 · 1.5 · 0.5 | 6 · 1.5 · 0.8 |
| 12 green, steel | 12 · 0.3 · 0.0 | 12 · 0.5 · 0.0 | 12 · 0.7 · 0.0 | 12 · 0.7 · 0.0 | 11 · 0.8 · 0.2 |
| 12 trained, leather | 12 · 0.3 · 0.0 | 12 · 0.5 · 0.0 | 12 · 0.6 · 0.0 | 12 · 1.1 · 0.0 | 12 · 1.7 · 0.0 |
| 12 trained, iron | 12 · 0.2 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.4 · 0.0 | 12 · 0.8 · 0.0 | 12 · 0.8 · 0.0 |
| 12 trained, steel | 12 · 0.0 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.3 · 0.0 | 12 · 0.3 · 0.0 | 12 · 0.2 · 0.0 |

| bandits, stormed | 4 | 6 | 8 | 10 |
|---|---|---|---|---|
| 4 green, leather | 12 · 0.1 · 0.0 | 12 · 0.7 · 0.0 | 10 · 0.5 · 0.4 | 6 · 0.8 · 0.5 |
| 4 trained, leather | 12 · 0.0 · 0.0 | 12 · 0.0 · 0.0 | 12 · 0.1 · 0.1 | 12 · 0.6 · 0.0 |
| 7 green, leather | 12 · 0.2 · 0.0 | 12 · 0.3 · 0.0 | 12 · 0.6 · 0.0 | 10 · 1.0 · 0.2 |
| 7 trained, leather | 12 · 0.1 · 0.0 | 12 · 0.0 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.2 · 0.0 |
| 12 green, leather | 12 · 0.1 · 0.0 | 12 · 0.5 · 0.0 | 12 · 0.5 · 0.0 | 12 · 0.7 · 0.0 |
| 12 trained, leather | 12 · 0.1 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.1 · 0.0 |
| 4 green, iron | 12 · 0.0 · 0.0 | 12 · 0.0 · 0.0 | 12 · 0.0 · 0.0 | 12 · 0.1 · 0.1 |

Everybody else in iron or steel loses 0.1 or less to bandits at any strength.

A sneak, with the unseen in a hundred before the rest:

| goblins, by stealth | 6 | 8 | 10 | 13 | 16 |
|---|---|---|---|---|---|
| 4 green, leather | 58 · 1 · 0.5 · 0.4 | 50 · 0 · 0.5 · 0.9 | 67 · 0 · 0.2 · 0.8 | 50 · 0 · 0.3 · 1.5 | 42 · 0 · 0.3 · 1.6 |
| 4 green, iron | 29 · 4 · 0.3 · 0.5 | 25 · 3 · 0.3 · 0.9 | 29 · 0 · 0.4 · 1.4 | 12 · 0 · 0.2 · 2.2 | 25 · 0 · 0.2 · 2.0 |
| 4 trained, leather | 67 · 2 · 0.2 · 0.1 | 67 · 2 · 0.2 · 0.2 | 67 · 0 · 0.4 · 0.5 | 54 · 0 · 0.2 · 1.1 | 46 · 0 · 0.6 · 1.2 |
| 4 trained, iron | 29 · 8 · 0.5 · 0.1 | 33 · 8 · 0.5 · 0.0 | 29 · 8 · 0.7 · 0.2 | 12 · 3 · 0.5 · 1.1 | 21 · 4 · 0.3 · 1.1 |
| 7 green, leather | 58 · 3 · 0.5 · 0.5 | 38 · 4 · 1.0 · 1.0 | 42 · 2 · 0.9 · 0.8 | 21 · 1 · 1.0 · 2.9 | 29 · 0 · 0.8 · 2.7 |
| 7 green, iron | 8 · 10 · 1.0 · 0.2 | 8 · 10 · 1.6 · 0.2 | 8 · 8 · 1.2 · 0.7 | 4 · 6 · 1.1 · 1.3 | 4 · 4 · 0.7 · 2.1 |
| 7 trained, leather | 54 · 6 · 0.5 · 0.1 | 42 · 7 · 0.7 · 0.0 | 42 · 6 · 0.8 · 0.1 | 25 · 6 · 0.9 · 1.2 | 29 · 6 · 1.4 · 0.5 |
| 7 trained, iron | 12 · 10 · 0.4 · 0.0 | 12 · 10 · 0.5 · 0.0 | 8 · 10 · 0.8 · 0.0 | 4 · 11 · 0.9 · 0.1 | 4 · 10 · 1.3 · 0.5 |

Seven or more in iron are nearly always found out. Seven or twelve green dwarves in metal still win oftener so than by storm against thirteen or more; trained ones do as well or better by storm, and a party of four loses more of its own to the cage.

The order to turn back, for green dwarves who storm goblins; won of twelve, and dead or taken:

| | at the first | a third | half | never |
|---|---|---|---|---|
| 7 in leather at 8 | 2 · 0.6 | 8 · 1.9 | 10 · 2.3 | 10 · 2.7 |
| 7 in leather at 13 | 0 · 0.4 | 0 · 2.2 | 0 · 3.6 | 1 · 6.6 |
| 7 in iron at 8 | 3 · 0.3 | 11 · 1.4 | 12 · 1.5 | 12 · 1.4 |
| 7 in iron at 13 | 0 · 0.3 | 1 · 2.3 | 4 · 2.8 | 7 · 4.4 |

The region's peril is the goblins' metal, and weighs as much as their number: at peril 1 seven green in iron storm thirteen goblins eleven times of twelve, at peril 3 never. With a medic, a handler and two mules, seven trained in iron bring some 1450 ☼ from a goblin camp of eight, the fallen's arms and clothes among it, and some 240 ☼ from bandits.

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
- `sorties.strength(key)` — its strength now; `sorties.holders(key)` — who holds it now, by species

Besides the reader, `@systems/sorties` exports the plain functions these are made of: `placesInReach`, `drawnPlaces`, `placeStrength`, `foundStrength`, `placeHolders`, `placeTier`, `caveBeast` and `drawHolds`. The system's method `learn`, of a place, a state and who told of it, is the one way a hall learns of a place.

### Commands

None.

### Events consumed

`CaravanAtDepot` (traders' talk).

### Events emitted

`PlaceLearned { place, kind, known, from, civ? }`.

### Registrations

Panel `sorties` ("Our raids", `[r]`); announcement `PlaceLearned` (note, category `abroad`, a line for each state).

## Player-facing behavior

- **Log.** "The Hillfolk traders speak of a cave, 3 days to the north-west: [r]."; "The Wildwood traders tell of Cinder Hole, a beast cave, 3 days to the north-west, held by a band of wolves: [r].".
- **Our raids** (`[r]`; [`ui-screens/panels.md`](../04-implementation/ui-screens/panels.md) § Our raids): the places heard of, the nearest first, each with its glyph, name, road, holders and goods as far as the hall knows them.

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
| `CAMP_WATCH` | 2 | holders | |
| `WATCH_TILES`, `LOOK_TICKS` | 7, 10 | tiles, ticks | |
| `SEEN_SOFT`, `SEEN_METAL` | 20, 50 | ‰ a look | |
| `WATCH_DOZES` | 250 | ‰ | |
| `RISE_TICKS` | 5–20 | ticks | |
| `GARRISON_LEASH` | 12 | tiles | |
| `SEIZE_TICKS`, `FREE_TICKS`, `LEAD_TICKS`, `STRIP_TICKS` | 20, 40, 30, 30 | ticks | |
| `CAPTIVE_DWARF_PERMILLE` | 250, 500 | ‰ | at a bandit camp, at a goblin camp |

## Acceptance

`test/unit/sorties/t1646-places.test.ts`: every hall has a cave in reach, two halls on one world find the same places, a later wave moves none, a trader's talk makes a rumour and then more of it, a view holds nothing the hall was not told, a save keeps it all.

`test/unit/sorties/t1649-cave-fight.test.ts`: a cave is the same ground every time and all of it can be reached, a sneak nobody hears strikes no blow, one that is heard meets them all, turning back saves lives, the takings and what is left add up. `test/unit/sorties/t1655-camp-fight.test.ts`: the same of a camp, who stands where at which hour, a sneak nobody makes out frees the captive, the alarm wakes the rest, a people keeps whom it fells and does not leave its ground, a won camp gives up its captives, arms, stolen goods and beasts. `test/unit/t1645-pocket.test.ts`: a fight is the same however it is worked out, and leaves no trace in the hall.

## Extension points

A new kind is rows in [places.md](../03-content/places.md): its lie, strength, holders, ground and goods. A sort of good that is no item or animal needs a rule where the loot is made.
