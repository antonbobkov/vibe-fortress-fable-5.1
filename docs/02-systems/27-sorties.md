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
3. Every kind takes part in the roll, built or not. A hall finds only the kinds whose `wave` is `PLACE_WAVE_BUILT` or lower. A later wave switched on therefore adds places and moves none. All five waves are in the game.
4. No place lies in the sea, on a glacier or in a people's home region, and none that a hall hears of lies in its own.
5. All the places of a world are found at once, the first time one is asked for, since a name looks at the names about it: of two places within twice the reach of each other no two bear one name ([places.md](../03-content/places.md) § Names of places). It takes 3 to 6 ms, once a session.

**The first cave.** The first raid of a green hall is on a cave, so one lies near it: the nearest beast cave no more than `FIRST_CAVE_TRAVEL`'s second number off. Where there is none, the nearest region between its two numbers that could hold one and holds nothing holds one, the lowest id on a tie, or the nearest there that holds nothing. Where the land has no room for it so near, it is the nearest cave in reach, and where there is none at all, one is put in the nearest region that could hold one, or that holds nothing. A cave put there is drawn on `hash(S, 'worldgen.places.near', region id)`. Its grain is taken modulo `FIRST_CAVE_GRAINS`, so a little less than in another cave holds it and lies in it, and no spider lives there. It is the first place the hall is told of. All that is this hall's: another hall on that world may find the same cave as the world drew it, or not find it. Only a hall with no other land about it, alone on its island, has none.

Travel cost is that of a region's distance to a people's home: 1 a region, 2 into mountain or alpine, over the four sides, never over the sea ([01](01-world-generation.md) § Travel). A place lies `SORTIE_DAYS_PER_COST` days off for each point.

Measured over 24 worlds and 6,268 halls (every fifth region of ten small, ten standard and four large worlds), by all kinds, and for the caves at `PLACE_WAVE_BUILT` 1:

| | small | standard | large |
|---|---|---|---|
| beast caves in reach, mean (median) | 2.0 (2) | 3.3 (3) | 3.6 (3) |
| travel to the first cave, median, one in ten farther than | 3, 5 | 3, 5 | 3, 5 |
| halls with a first cave within five days | 96% | 99.5% | 99.9% |
| halls with no cave, nearly all alone on an island | 4% | 0.5% | 0.1% |
| all kinds in reach, median (one in ten below, above) | 3 (1, 7) | 7 (2, 13) | 6 (2, 14) |
| bandit camps, goblin camps in reach, mean | 0.2, 0.7 | 0.7, 1.7 | 0.6, 1.5 |
| barrow fields, settlements, holds in reach, mean, by the world's draw alone | 0.6, 0.1, 0 | 1.2, 0.4, 0.1 | 1.6, 0.1, 0 |

**Lairs.** The great beasts that may come to a hall ([18](18-threats-monsters-and-raids.md) § Great beasts) live somewhere. For each kind the hall's own region can send, in the order of their rows, the nearest region of a biome it is at home in, `LAIR_TRAVEL_LEAST` or more off, is its lair, one that holds nothing else if there is such a one. A beast with no home in reach has none, and a hall no beast ever comes to has no lairs. It is drawn on nothing, and is the hall's own as the nearest cave is.

**A hold and a neighbour.** Where a hall's own region has peril `GIVEN_HOLD_PERIL` or more and no goblin hold lies within `GIVEN_TRAVEL`'s second number, one lies between its two numbers. A hall with no steading or grove so near is given one in the same way, at any peril. The region is drawn on `hash(S, 'worldgen.places.given', hall's region, kind)` from those that hold nothing else of this hall's or of the world's: from those where the kind may lie, or where there is none, for a hold from those of peril `GIVEN_HOLD_PERIL` or more, and at last from any. Its grain and name are drawn next. No hold nearer than the first number is told of. All that is this hall's, as the first cave is; it moves no other place and changes no name, so an older game finds them beside what it has heard of already.

Of 8,883 halls of twelve standard worlds, every kind built, so many in a hundred have one within so many days:

| | 3 | 5 | 8 | 12 |
|---|---|---|---|---|
| beast cave | 68 | 100 | 100 | 100 |
| old hall | 32 | 58 | 82 | 93 |
| barrow field | 35 | 58 | 81 | 92 |
| lair | 73 | 73 | 73 | 73 |
| goblin camp | 12 | 24 | 43 | 65 |
| bandit camp | 6 | 10 | 20 | 35 |
| steading or grove | 1 | 21 | 98 | 98 |
| goblin hold, of the 2,350 halls at peril 2 or more | 0 | 23 | 99 | 99 |

**The player's own.** A hall of an earlier game in the same world that ended ([02](02-embark-and-loadout.md) § Ruins) is an old hall there, under its own name, in place of whatever its region held. The Legends know it: a hall in whose reach it lies learns of it by itself, `known`, one a day (`from: 'ruin'`).

### Strength

`strength = min(max, base + ⌊grain × spread / 1000⌋ + ⌊years × a year⌋)`, by the kind's row ([places.md](../03-content/places.md) § How strong), less the kind's `near` where the place lies no more than `NEAR_TRAVEL` off, for whoever lives so near a hall does not sit there in strength. `years` is the calendar's year, 1 in Year 1. The strength without the years is what the place was *found* with, and its goods go by that.

Who the points are is § Who holds them of the content. The plain numbers come first, then the shares of what they left, then the rest; an `on top` row is besides. A row with a `year` holds from that year on. One with a `role` leads or shoots, as 18's captains and archers do; the panel says so ("6 hillfolk bandits, 2 with bows and a leader in iron"). Gear is of the tier of the place's region, its peril up to 3 ([18](18-threats-monsters-and-raids.md) § Hostile gear).

**A hold that was taken** is empty for its years, and then its people are back, each time `back` in a hundred stronger, up to `back at most`, whatever the row's own most. They never sleep again, and what they bring with them is drawn anew. What the hall left lying there is there still, and a captain's artifact that it did not get is in the new captain's hand.

### Beasts of a cave

One species holds a cave, drawn once on `hash(S, 'places.holders', region id)` by weight:

- each `wild`, `aggressive`, walking species of the region's biome, at its weight there. A later animal only where the region has it, and none that a trait of the region bans;
- `cave_crawler` at `CAVE_CRAWLER_WEIGHT`, where the region's deepness is `CAVE_CRAWLER_DEEPNESS` or more, and alone where nothing else lives.

A point is a beast of `CAVE_BEAST_SIZE`, so there are `strength × CAVE_BEAST_SIZE / size` of them to the nearest whole, a size under `CAVE_BEAST_LEAST` counted as that. At strength 5: five crawlers, six wolves, four wargs, two bears. There is always at least one. A crawlers' cave of grain `CAVE_SPIDER_GRAIN` or more has one giant cave spider besides.

### What a place holds

Drawn once, when the hall first hears of the place, on `hash(S, 'places.holds', region id, kind)`. Every row of the kind takes three draws, its chance, its choice and its count, whether it holds or not, so a change of one row moves no other. A range of counts grows with the found strength, `⌊count × found / base⌋`; in an old hall by half as much, `⌊count × (base + found) / 2 base⌋`; a single count does not. What a rock bears follows the geology's layers: gems by their host stones, flux by the flux stones among them.

**What the dead left.** An old hall's `arms` lie by the bones: arms of bronze and iron, worn poor (`WORN_ARMS`, `WORN_METALS`, `WORN_QUALITY`). `artifact` is one thing with a name, made as a sealed vault's is ([13](13-items-and-storage.md) § Artifacts) with one to `OLD_ART_BUDGET` traits, from that hall; until it is home the hall knows of it as "something with a name". In a hall of the player's own there lie besides its own artifacts, `OWN_ART_MOST` at most, and of what the ruin's record has of arms, crafts, gems and metal the dearest for their weight, up to `OWN_THINGS_WORTH` ☼.

A mound's `grave` is a weapon or a piece of armour of bronze and a ring, poor, each marked with the mound it lay in. A lair's `trophy` is the beast's own great hide, horn or heart, as it drops one at the hall's gate ([09](09-hunting-gathering-fishing.md)); its `stolen` is as a camp's. What a great beast carried off from the hall itself is in the grudge book (`beast_took`), and lies there as the very things.

Distance adds nothing to the goods. It is paid in days.

What a raid brings away is gone from the place, and what it leaves is what the next one finds: the list of the fight's end takes the place of the drawn one.

**What a cave is worth.** The goods of the first cave, and what seven dwarves and two mules could carry of them by worth for weight, over 2,943 halls of ten standard worlds, in ☼ (`test/perf/t1690_first_cave.test.ts`, which has the caves of the table above too):

| of ten halls | the 1st | 2.5th | middle | 7.5th | 9th |
|---|---|---|---|---|---|
| days to the first cave | 2 | 3 | 3 | 4 | 5 |
| it holds | 107 | 199 | 378 | 625 | 910 |
| brought | 94 | 186 | 358 | 591 | 864 |
| the best of the nearest three, brought | 246 | 441 | 630 | 924 | 1,248 |
| a dwarf-day, there and back | 1.8 | 3.5 | 6.8 | 12 | 18 |

A dwarf at home makes some `HOME_DAY_WORTH` ☼ a day, and a caravan brings about 2,500 ☼ of goods that must all be paid for. So the middle first cave pays for its days and little more, a good one does well, and the reason to go farther is what the hall cannot dig at home. Of the halls whose own rock lacks it, a cave in reach has flux for 77 in 100, salt for 61, brimstone for 51, diamonds for 33, zinc for 29, sapphires for 28, rubies for 19 and platinum for 12.

### What the hall lacks

`RARE_GOODS` are the goods worth a walk: `sorties.lacks()` gives those of which the hall has nothing in stock, what its own rock does not bear first, and then in the order of the list. A metal is had in its ores too, any flux stone is flux, and salt is had in halite. The traders have ears for it (§ What the hall knows), the panel names the first of them in its line "We lack", after iron, copper and cloth while the hall has none of those (of a metal, no bar and no ore: a pick or a bolt of it is no iron to work), five in all, and the send screen sets a mark at the good.

### What the hall knows

A hall knows nothing of a place until it is told, and what it knows only grows.

| State | How | What it is told |
|---|---|---|
| `rumoured` | traders' talk | what a rumour calls the kind ("a cave"), how far and which way |
| `known` | more talk | its name and kind, who holds it and about how many (18's few, band, horde; one alone is one), and the `PLACE_KNOWN_GOODS` dearest of its goods |
| `scouted` | the hall's scouts | the count of its holders on the day they looked, and all its goods with their counts |

**Who can go.** Nobody tells a hall of places it can send nobody to. In the hall's first year the traders are silent about places until `NEWS_ARMED` of its squads' members hold a weapon; from the year `NEWS_YEAR` on they talk to any hall (play-test 62: three raids on offer to eleven dwarves with two picks). The tables below were measured before this rule, with talk from the first caravan on.

**Traders' talk.** When a caravan reaches a depot, its people, if their standing is `PLACE_TALK_MIN_STANDING` or more, tell of two places, each on a line of its own in the log, with no draw:

1. *Of what the hall lacks.* The first of all is the first cave, `known` at once, so that the hall can go there. After it, a place that holds something the hall lacks, if no place it knows of has that already: the most wanted lack first, the nearest place that has it, but any lack that a place within `NEWS_NEAR_TRAVEL` answers before one that lies farther. Such a place is `known` at once, told by that good (`said`). Where nothing answers, they tell only the second.
2. *Of what lies about.* The nearest other place in reach that the hall has not heard of: a rumour, but known at once where the hall has heard of no place yet. When there is none left they tell more of the nearest rumour, which is then known.

A people says nothing of its own settlements. It speaks of lairs last, until the hall's year `NEWS_LAIR_YEAR` or until a great beast has been at the hall and left its tracks; from then on a lair is a place like another.

Measured over 2,121 halls of ten standard worlds with every kind built, by the rule alone: three caravans a year, no losses and no tracks. Of a hundred halls that have the kind within three days, and within all their reach, so many have heard of one:

| | within three days, after 1, 2, 3 years | in reach, after 1, 2, 3, 5 years |
|---|---|---|
| old hall | 98, 100, 100 | 70, 89, 93, 99 |
| barrow field | 99, 100, 100 | 66, 86, 91, 99 |
| lair | 2, 8, 100 | 2, 8, 100, 100 |
| goblin camp | 97, 100, 100 | 38, 61, 68, 91 |
| bandit camp | 96, 100, 100 | 29, 45, 54, 79 |
| steading or grove | 97, 100, 100 | 30, 65, 76, 98 |
| goblin hold | — | 25, 60, 68, 96 |

**Tracks.** A great beast that has been at the hall and is gone, alive or dead, leaves a way to follow: its lair is `known` that day (`from: 'tracks'`). One slain at the hall, or turned to stone there by the sun, leaves its lair open, with nobody in it and everything on the heap.

**A scouts' report** gives the count for `SCOUT_FRESH_DAYS`. After that the place still counts as scouted, its goods as they saw them, but of its holders only about how many. A second look makes it fresh again.

A place heard of is written down as it was that day: its region, grain, name, beast and goods. No later change of the tables, and no kind switched on, changes a place a hall has been told of.

A party that comes home from a place has seen it as scouts do. Once none of its holders is left standing, nobody holds it for its kind's years (`empty` in [places.md](../03-content/places.md) § How strong), or ever again where the row has none. The hall knows that nobody is there and from which season somebody may be (`PlaceView.empty`), and is told only of what still lies there, not of what its holders had on them. A wand is told of where scouts or a party have seen a hexer, not of every goblin camp.

### The order

`SendSortie` names a place, a way in, and who goes. Everything is checked when it is given, in this order, and the send screen is told every reason at once (`sorties.check`).

| Refusal | When |
|---|---|
| `not_found` | the hall has not heard of the place, or somebody chosen is not there to go |
| `bad_setting` | more than `SORTIE_MAX_SQUADS` squads, `SORTIE_MAX_HANDS` hands, `SORTIE_MAX_BEASTS` animals or `SORTIE_MAX_FIRST` goods to take first; scouts with any of them |
| `one_out` | another raid of ours is not over |
| `not_known` | a raid on a rumour; scouts may go |
| `out_of_reach` | the place is beyond `SORTIE_REACH` |
| `too_few` | fewer than `SORTIE_MIN_FIGHTERS` of the squads can go |
| `home_floor` | fewer than `SORTIE_HOME_FLOOR` grown dwarves would stay |
| `threat_near` | a hostile party is on the map or warned of (but for the beast of the lair they go to, § The lair), or ravens gather for one that is coming ([08](08-animals-and-domestication.md)). A thief, and an ambush not yet sprung, are not told |
| `winter_closed` | a day of the trip falls in winter, unless the hall lies at peril `SORTIE_WINTER_PERIL` or more and the place not in mountain or alpine land |
| `short_supplies` | the food or drink for the trip is more than the hall has. What a party eats on the road it would have eaten at home, so what is left for those who stay refuses nothing: with less than `SORTIE_LARDER_KEEP_DAYS` days of it the send screen says how many |
| `no_way_in` | a sneak on a hold whose people are at home, and fewer than two ropes (`HOLD_ROPES`) in the stock |
| `unconfirmed` | an artifact goes with its bearer and the second yes, `artifact:<item id>`, is not given |
| `unconfirmed` | the place is a settlement, and the yes to its price, `robs:<people>`, is not given. It is asked before all others, and not of scouts |

**For a wall.** A raid on a hold takes something along for it, and the screen says what: for a storm a powder keg, or else a burst rune, or else nothing but the axes they carry; for a sneak two ropes. Nothing is chosen: they take the best the stock has on the day they set out. The keg and the rune are used up, and the ropes stay there. Scouts take nothing, and neither does a party to a hold that stands empty, for its gate is open.

A squad goes whole but for its children, its hurt, the caged, and those on a day off or at work on an idea. A **hand** is a grown dwarf of no squad who goes along and fights only what comes at it: a medic, a miner or a handler by its best skill, or a pair of arms. **Scouts** are one or two grown dwarves, who go, look and come home, and fight nobody.

### The muster

The party is called to the depot, or to the wagon where there is none, and what is said of it names the one it is. Work, drill, watch and talk are left for the call; a meal or a sleep begun is finished. An animal walks there by itself. The wounded are not called: a patient stays at home, and the send screen says so.

**Before they set out** each drinks, eats and sleeps, from the marks of `MUSTER_NEEDS` on. Then he goes, and once on his way he stays called.

**Who has come once has come** (`gathered`): `MUSTER_REACH` tiles from his place, called and able. They set out from the depot when each of them has come, wherever he is by then. They walk to the edge of the map that faces the place, or another when that is sea or cannot be walked to, and step off together when each has come there and is within `MUSTER_NEAR` tiles and `MUSTER_NEAR_LEVELS` levels of his place, free of any foe.

**Who waits** at either place, and who is out of doors on the way to the edge, eats, drinks and sleeps where he is. From his own marks on ([10](10-dwarves.md) § Needs) a meal or a drink of the hall's stock is brought out to him, as the food for the road is; he lies down from the mark of rest at his place and from the critical one on the way. When they set out from the depot, whoever slept gets up, unless he is still past that mark.

**A foe on the way** sends nobody home. A soldier on duty fights one in sight that he can come at. Anybody else keeps where he is or runs from one near him, no farther than out of its sight. Then each goes on. A comrade's fight elsewhere ([16](16-combat.md) § Squads) calls only those he needs, when he has too few with him for the foe; a foe inside the doors calls those who have not set out for the edge. The food and drink are taken from the hall's stock as they step off. For each live animal the place holds the party counts on one empty cage of the stock.

**When somebody is missing.** The time is up when `MUSTER_DAYS` (at the edge `MARCH_DAYS`) are over, or as soon as only those are missing who cannot come (the dead, the hurt, the caged, one on a day off or at work on an idea). Are they one in `MUSTER_SPARE` of all who were ordered or fewer, those who stayed at home already counted, the others go without them, and the log names who stayed. Of a party of five, and of scouts, nobody can be spared so. Are they more, nobody leaves: the player is asked (`SortieShort`), with who is missing, what keeps each, and the fight tried again for those who are there.

| Answer | What comes of it |
|---|---|
| go (`AnswerMuster`, `go`) | those who are missing are out of it (`stayed`) and the rest go on, as long as `SORTIE_MIN_FIGHTERS` fighters are there. The command names whom the player leaves; is another missing by then, it is refused |
| wait (`wait`) | `MUSTER_WAIT_DAYS` more, then the same question |
| call it off (`CancelSortie`) | |
| none | they wait `MUSTER_WAIT_DAYS`, and leave if all have come. Else it is called off (`too_few`), and the log says who did not come |

The hall does not know whether the player's pauses are on: the last row is the rule for all, and the log says it with the question.

**Who is taken out of his squad** before they have left (`SetSquadMembers`, `DisbandSquad`) stays at home (`stayed`), and the others go without him. Are fewer than `SORTIE_MIN_FIGHTERS` left, the raid is called off (`too_few`).

Until they have left the order can be called off (`CancelSortie`). It is called off by itself when nobody answers (`too_few`), when a hostile party comes or is warned of (`threat`), when the stock has fallen short (`short_supplies`), when the ropes for a hold are gone (`no_way_in`), or when no edge can be walked to (`no_way`).

### The road

A trip is the days out, `SORTIE_DAYS_AT_PLACE` there and the same days home, and from the day it leaves the map the party is due when those are over. The order, which cannot know how soon they gather, names the latest day: `MUSTER_DAYS` and `MARCH_DAYS` more than the trip. The fight is worked out on a small map of its own in the day after they leave, two of its ticks to one of the hall's, and sealed. No save holds a fight half worked out: after a load it is begun again, and what it is behind is spread over the rest of that day, never made up in one tick. Nothing shows it: the hall hears of it from a runner, at the gate, or not at all.

- **The runner.** From a place taken or slipped out of, with `RUNNER_MIN_ROAD` days or more to walk home and somebody unhurt besides another, the quickest of the unhurt comes in `RUNNER_DAYS_AHEAD` days before the rest and tells who was hurt there and who is dead. A wound one went with is not told of.
- **In the hills.** A party due while a hostile party is on the map, or will be within `COME_IN_TICKS`, waits off the map until it has gone. One that is warned of and farther off does not keep them out: the hall wants its fighters at home for it.
- **Calling them in** (`CallInSortie`). While they wait, the player may call them in at once. They step on together at the tile they left by; is a foe that can be seen within `CALL_IN_CLEAR` tiles of it, or one on its way by that edge, they go round to the tile, on any edge a foe can be walked to from, that is farthest from the nearest foe. All they carry, the dead among it, is laid down where they step on, and nobody walks them to the depot: the squads are under the player's orders, hands and animals do as they do at home. The count at the gate is made as always, and the tale ends with a line of it (`home.called`). Before it is done the player is told how many they are, how many of them hurt and senseless, the edge, which enemies are seen and how many tiles the nearest is from there; or that nobody can see them; or when they come and where (`callIn()` of the reader, `c_call_in`).
- **Overdue and lost.** A party of which nobody is coming home is due like any other. `OVERDUE_DAYS` later the log says so. `STRAY_DAYS` after the day due one of its animals comes back alone. `LOST_DAYS` after it a trader's boy brings the word, and only then are they dead to the hall.

### Being away

One who steps off keeps its entity and with it what it is to others. What a system finds a dwarf *to work on* by is put away in its `Away` and put back when it steps on: `Motion`, `Body`, `Needs`, `Brain`, `Labors`, `Worker`, `Mood`, `Equipment`, `Soldier`, `Tame`, `Rune`, `Spellbound`; `Position` goes altogether. So a loop over the hall's people does not meet it, and only what must count the away asks for them (10's `away()`).

| What | While one is away |
|---|---|
| Population, renown, immigration and its cap, the legend, a save's head, the hall's end | it counts: a hall whose last dwarves are away has not fallen |
| `dwarves.list()`, `adults()`, the labors and units panels, idle hands | not there |
| Title | kept, and no vacancy is told. Its duties lapse: another trades as broker would, any medic heads the hospital, a Warden drills nobody, the Thane reads no names |
| Bed, bedroom, tomb, what it owns at home | kept. No new room is given it |
| Squad | keeps its members, name, orders and station; who is home stands them. No arms or armour of the hall's stock are given to one who is away. `DisbandSquad` and `SetSquadMembers` are refused (`on_sortie`) |
| An artifact it bears | goes along. `SetBearer` of it is refused (`on_sortie`) |
| Work, workshops, trade | takes no job; a job upon it (an animal to shear) is called off as it leaves |
| Needs, mood, healing, drill, runes | stand still, as they were when it left |
| Age, ties, grudges | go on. Two who are away together gain a talk for each day |
| Thoughts, wakes, the midwinter feast, wishes, the wish of a lingerer | it has no part in them and hears nothing of the hall |
| What it carries | in its hands and in the hall's wealth; nobody may fetch it |
| The squads' looks at their kit (16) | pass it by: it takes nothing of the stock at home, and what is laid down as the others come back is not for one who fell |
| Animals | graze, breed, give and eat nothing, and take no place in a pasture's cap |
| Caravans, raids on the hall, beasts, alerts | as for a hall with those at home |

### Coming home

They step on at the edge they left by and walk to the depot. The **count at the gate** is made as they step on:

- The living have the wounds, the skills, the kit and the spent bolts the fight left them. A wound does not bleed on the road. With a medic coming home too, each open one is bandaged; else it is rolled for infection as at home, once for each day of the way back and at most `ROAD_INFECTION_ROLLS` times. The send screen says so when none of the hands can bind one ("No medic goes along. Their wounds stay open on the way home, and may fester."). Whoever dies of it at home has nobody's name to it: who last struck him here is forgotten as he comes back.
- **The dead** whom the living or the animals carried are laid down at the depot in what they wore, and the hall buries them. The others, and the living who were left to beasts, are dead to the hall and there is no body. Whom a people keeps is held (§ The taken).
- **Things.** What one brings that another set out with, and what an animal carries, is laid at the depot and is nobody's. What was left there is gone from the hall, and what of it is worth a line lies there for another raid (§ The grudge book). An artifact is told as lost (`left_abroad`). An artifact among the takings that the hall has already (its captain lost it at the gate meanwhile) is not laid twice: the same name, kind and material. Another that only bears the same name is.
- **The place.** With none of its holders standing, nobody holds it for its kind's years, and what was dug open there or set off is so from then on: after a lost raid too, from the day the hall knows of it. What came there while the party was on its way home (a ransom paid, a new store) is there still.
- Mourning begins at the count, not at the runner's word.

A thing of the hall's is therefore always one of four: with its bearer, at the depot, used up, or left with one who fell or is held.

**The takings** are laid down on the depot's tile as they step on, in stacks, and are goods like any others: the haulers fetch them. A people's own beast (a cow, a horse) comes on a rope and is the hall's, tame. A wild one is in one of the cages that went along, empty, on the back of an animal or a dwarf. One cage goes for each wild animal the hall knows to be there, as far as the stock has them, and those not used come home. What the fight made out of the hall's own (half a sheaf of bolts) comes home with its maker and its wear. The line of the log names what they brought, the dearest lot first, and its worth.

**What they feel** ([15](15-happiness-and-morale.md)). Those who went: `saw_another_valley`, `went_for_it` where a good the order named first came home, `left_one_there`. Those at home: `cold_side_of_the_bed` and `empty_chair` when they leave, `they_are_late` when they are overdue, then `counted_them_home` when nobody is missing, or `one_short_at_the_gate`; a friend of the dead who was on the raid himself has `one_short_on_the_road`.

### The taken

A people keeps alive whom it fells (§ The fight, *Prisoners*). To the hall he is neither dead nor lost: he is **held** at that place. The runner names him, and so do the count at the gate and the word of a lost raid; from then he is on the roll as held.

While he is held he is away as one on the road is (§ Being away): his bed, his friends, his place in the count and his title's vacancy wait. He is out of his squad, so that it can be sent again, and has his place back when he comes if there is one. He keeps the clothes he has on. His weapon and his armour lie there, with the hall's other lost things. The grudge book has a `kin_held` line for him. His friends and his wife have the thought `friend_in_a_cage`.

| How it ends | When |
|---|---|
| **Our raid** lets him out | whenever a party wins the place, or a sneak whose order names `captive` first, or finds him there, opens the cage. He comes in with it, where it does |
| **Bought back** | bandits only (`RANSOM_PLACES`). `RANSOM_ASK_DAYS` days after the hall heard of him a boy brings the price; it stands until he is given up. Goblins sell nobody |
| **Walks in** | on the first day of each season one in ten (`CAPTIVE_WALKS_PERMILLE`), when he has been there `CAPTIVE_WALKS_AFTER` days. He will not say how |
| **The cage stands open** | the place has fallen, and he was not brought: he is home after the days of the way |
| **Lost** | after `CAPTIVE_DAYS`, a year. He dies to the hall (`held_abroad`), without a body, and it can carve him a slab |
| **Sent home** | a settlement sends him on foot after `SETTLEMENT_HOLD_DAYS`, whoever robbed it: unharmed, fed, and without his arms, which they keep. No other end awaits him there but the first and the fourth |

While a raid that set out when he was there is not home, no other end comes to him: whether it brings him is known when it is told of.

**The price.** `CAPTIVE_RANSOM_MIN` ☼ and `CAPTIVE_RANSOM_LEVEL` for each level of his best skill, `CAPTIVE_RANSOM_MAX` at most, in one of `RANSOM_GOODS`: drawn from those the stock can pay whole, and where it can pay none, the one it is nearest to. What is asked for another of the held counts as gone from the stock, so that a second price is in another good where the hall has any. `PayRansom` takes the goods from the stock, the nearest to the edge first. They lie in the bandits' hoard from then on, for the next who come there. He is home after the days there and back.

**Home.** He comes on at the edge that faces the place, not while foes are about. He is hungry, thirsty and tired (`CAPTIVE_NEEDS`). After `CAPTIVE_MENDS_DAYS` days his wounds have closed, and a bad one on the head has left its scar; before that they are bound, and go on healing at home as any others (17). What he was made to do there he does a level better, up to ten: `cooking` for bandits, `weaponsmithing` for goblins. The hall knows the place as after scouts. He has `home_from_the_cage`, his friends `friend_out_of_the_cage`, and his line is struck. One who is lost has his line closed as `lost`, and a `kin_killed` line is written in its place, which only that people's fall strikes.

### The freed

A captive who is not the hall's (`captive` among the goods) comes home with the party. One of the Hillfolk thanks the hall and goes, and his people hear of it ([20](20-trade-and-caravans.md) § Reputation). A dwarf of the Mountainhome asks to stay six times in ten (`STRANGER_STAYS_PERMILLE`), while the hall is under its population cap: a trader by trade, who has learned what the taken learn there. Else he goes home, and his people hear of it.

### What each people does back

A fight with a people is told of once, when the hall is (`PlaceSacked`), whatever came of it. So is one with a great beast in its lair, with the `beast` in place of the people. Other beasts do nothing.

- **The camp.** One that has seen the party and still stands is **wary** from then on, until it is emptied: nobody sleeps, the watch is doubled, and the send screen says so. The trial fights know it.
- **The dead.** Those a raid killed where others still stand are missing there for `FALLEN_DAYS`, by their kinds, and at least one is always left: a captain who fell leads nobody the next time. The panel, the trial fights and the next fight have the same holders, and the send screen says how many fewer they are. The restless dead of an old hall who were struck down stay down for good, and so do the dead of a barrow field (§ The barrow field). Winning wipes it out with the place.
- **The goblins** send a raid of their own for a camp struck and left standing, and none for a time after one that is taken, two seasons the first time in a year and less after it ([18](18-threats-monsters-and-raids.md) § The answer). A sneak nobody saw has no answer.
- **The goblins of a hold** do as those of a camp do. The first hold a hall takes is talked of like a treasure vault: renown rises by `RENOWN_HOLD_TAKEN`, for good, once ([18](18-threats-monsters-and-raids.md) § Renown).
- **The Hillfolk** mind it a little: their bandits are Hillfolk gone bad, and each one killed abroad costs as much standing as one killed at home ([20](20-trade-and-caravans.md) § Reputation).

- **The Hillfolk, for their graves.** Each mound opened costs `BARROW_REP`, as one on the hall's own land does ([20](20-trade-and-caravans.md) § Reputation). The send screen says so with the figures: what each costs, how the hall stands with them now, and that at `CARAVAN_BAN_REP` their caravans stop.
- **The dead of the mounds** want back what lay with them ([18](18-threats-monsters-and-raids.md) § What a grave wants back). `GraveRobbed` names the things brought home from each mound whose own dead was not laid to rest there.
- **A great beast** slain in its lair comes to the hall no more, as if it had been slain at the gate. One that woke to a theft and stands comes for what is gone ([18](18-threats-monsters-and-raids.md) § Great beasts, A lair robbed). A theft it slept through has no answer. While our raid is on its way to a lair or home from it, 18 does not send that beast.
- **A people who trade with us**, robbed: § The settlement, *The price*.

The send screen says beforehand which of these to expect.

### The settlement

A steading of the Hillfolk or a grove of the Wildwood, by whose land it lies in. Never the Mountainhome's: they are our own.

**Who is there.** Its guards, kitted as those of that people's caravans on an ordinary day: the Hillfolk with spears and shields, the Wildwood with bows. At home they fight better than the ones who are sent out on the road (`GUARD_SKILL`: 3 and 2), and the Wildwood shoots iron. The rest of its folk do not fight. They are behind a door that is barred and stay there: nobody can reach them, strike them or take anything of theirs, and the tale only shows them. Where a screen names the holders, they are guards.

**What is there** is what that people's caravans carry, in the store house (`STORE_LOT` caravans' worth of each good drawn: 3 for the Hillfolk, 5 for the Wildwood, whose goods are cheaper), and the animals in the pens, horses among them. It comes to some 4,300 ☼ at the Hillfolk's and 3,600 at the Wildwood's, more where there are more guards; single places of the measure below held from 1,500 to 8,500 and from 2,100 to 6,000.

**The price.** A visit that they see, or that takes or kills anything, costs, on the day the hall is told of it:

- `SETTLEMENT_REP` (−40) of their regard;
- their next two caravans, this year's among them if it was still to come ([20](20-trade-and-caravans.md) § Reputation effects). With a regard of −50 or less they stay away until it has grown again, however long that is;
- one of their caravans that is here: it has heard, packs up and goes;
- the hall's own peace of mind: `robbed_neighbours` for everyone at home and abroad but the greedy, who have `robbed_them_well`.

**After a won storm** nobody is there for its kind's year, and nothing: its folk come out from behind their door when the party has gone, and carry off all that was left (the hall's own lost things lie there still). A second visit brings nothing, costs nothing and asks nothing. When the year is over they are back, with a new store, and wary. The screens say that nobody is there, that what was left is carried off, and from which season they may be back; and of a people whose caravans stay away, that they traded with us once.

Scouts cost nothing, nor does a sneak that nobody heard and that took nothing: they never learn of it. The other people think no worse of us, and neither ever sends a war party.

It is told before it is made: by the send screen in its warnings, and in a question of its own, `c_sortie_robs`, with the regard before and after. Where that comes to −50 or less the question is `c_sortie_robs_deep`, which says that two years may not be the end of it. The answer is No unless the player says Yes.

**One they took** is a guest who is not free to go. They have no cage. His friends have `friend_with_the_neighbours`, and no `friend_in_a_cage`. He comes home not hungry (`GUEST_NEEDS`), having learned to look after animals, with `home_from_the_neighbours`; his friends have `friend_sent_home`. "The Hillfolk have sent Ketil Ironvein home. They kept his axe." The grudge book has a line for him, and is a little ashamed of it. A second raid can fetch him sooner.

### The grudge book

A loss with a place on it is a line in the grudge book, and striking the line brings the thing home. It is the hall's reason to go to a camp rather than a cave. The kinds of line are [places.md](../03-content/places.md) § The grudge book.

**Who has it.** What a party carries off lies in the nearest place in reach of its people that somebody holds: a thief's and the goblins' in a goblin camp or hold, the bandits' in their camp. A place that a raid of ours has left with nobody standing takes nothing more from that hour on, though the hall has not heard of it yet. Where there is none, nothing is written and nothing is kept, so a kind of place that is not built yet writes no line. The hall knows the place from then on (`known`, from `loss`), and the log has the line of the book and not a second one for the place.

**When.** The losses to a party are noted while it is here, and written when it is gone (`RaidEnded`): only then is it known who got away. One party writes at most one line for goods, one for the dead and one for each artifact.

| Line | Written when |
|---|---|
| `theft` | a thief got off the map with a thing or an animal. Always, unless it was a small thing |
| `goblin_loot`, `bandit_loot` | the party got off with a thing worth a line, or with things worth `GRUDGE_LEAST_WORTH` ☼ together |
| `artifact` | an artifact was carried off, by any of them, in the hand or in the bin it lay in |
| `kin_killed` | a dwarf was killed by one of the party who got away. One who died here, or sits in a cage here, has answered for it, and so has a death by a trap, a fall or a fire |
| `kit_left`, `body_left` | a raid of our own left things there, by the measure of `goblin_loot`; or its dead, with their kit |

`kin_held` is written for each of the taken, and struck when he is home, however he came (§ The taken). `beast_took` is written when a great beast is gone with a thing or an animal of the hall's, against its own lair; where it has no lair in reach, nothing is.

**What is worth a line.** Small things (food, drink, seeds, stone, logs, cloth and the like: whatever is not in `GRUDGE_KEPT`) are never named and only counted. A thing with a name, an owner or a masterwork's quality is worth a line by itself, and so are an animal and a body. A line keeps the `GRUDGE_THINGS_KEPT` dearest things, the bodies all; the rest are counted and are gone, and the book says so apart ("142 more things went with them, gone for good."), so that what it names is what lies there. Wherever things are told in a row (a line, a place on the raid page, the send list), the bodies come first, then the dearest. What is small and was in a barrel or a bag is counted with the barrel, as in the count of a party's loot (18).

**The things.** What lies there is the very thing: an item as a save would write it, with its quality, wear, name, maker and owner; the animal itself, off the map as the hall's own are on a raid (§ Being away); a body with whose it is. An artifact stays with 13, which knows it as away.

**When it leaves again.** Goblins keep what they have until somebody comes for it. Bandits sell on after the line's `years`, and the line is closed as `sold`: nobody has a thought of it. They sell nothing while a raid that set out when it lay there is not home. An artifact is never sold. A captain may bring one back in his hand ([13](13-items-and-storage.md)); while he is about, the line says so, and when the hall has it again the line is struck wherever that was; a line that is about more than it, when the rest is home too.

**Striking a line.** `SortiesSystem.settleGrudges(place, { things, won, at })` is the one way. It lays the things named down on `at`, or `all` of them, and strikes each line whose things are all home; a `kin_killed` is struck when `won`, that is, when those who hold the place have fallen. A line some of whose things are home stays open for the rest, and of a thing that came home in part the rest lies there still. A raid brings home what it carried out (§ The fight, *Loads*), whether it won or stole it, and nothing else: the record of the fight has what lies there (`PocketInput.ours`), and its end what was brought away (`PocketResult.ours`). What was lost after the party left is not in it. The line of the log that strikes it names what came home now, not what an earlier raid brought. Those killed are answered for by a raid that found holders there and left none standing.

**Who feels what** ([15](15-happiness-and-morale.md)). Everyone is glad of a line struck, `grudge_struck`; the owner of what came home has `got_mine_back`, its maker, if another owned it, `went_for_my_work`; the friends of one who is answered for have `grudge_avenged`.

### The port

A fight is a second world, and only `src/app` puts systems together. The system hands who stepped off to its `SortiePort` (`src/systems/sorties/port.ts`), gets the fight's record, and keeps it. `src/app/sortie-port.ts` is the port, and `sortieRecord` in `src/app/sortie-record.ts` makes the record of the real fight and of the trials alike. A save keeps the record. After a load the fight is worked out again from its start, to the same end. Once the raid has been told of, the tale keeps the record and the film the port made of the fight (§ The tale).

### The reckoning

While the player makes up an order, the fight it would come to is fought beforehand on other seeds, and the send screen counts how those trials ended. A trial is the rule of the real fight, from the same record: the party as it stands, the orders as set, the place as the hall knows it. Only its seed is its own: the real fight's is `<world seed>|sortie.fight|<place>|<visit>`, a trial's `<world seed>|sortie.trial|<place>|<visit>|<k>`. So the reckoning is as true as the rules are, and it never tells how this fight will go.

- **How many.** After `TRIAL_FIGHTS_ROUGH` the screen gives a rough idea, and calls it one ("Only 6 tries of the storm: a rough idea"): the counts with "about" and "or more", what may come home without a count and its worth to the nearest hundred, no word on whether the trade is a good one, and what a clean count cannot show as always. After `TRIAL_FIGHTS` the odds are worth reading. Before either it says that it is trying, and nothing more. Every line has its place from the start and is filled where it stands. The trials go on to `TRIAL_FIGHTS_MOST` while the screen stays on the order: twelve cannot tell a safe raid from one that is lost one time in fifteen. At a hold, where one fight has some fifty in it, they stop at `TRIAL_FIGHTS_HOLD`.
- **What it knows.** Of a place that scouts have just looked over, who holds it and all its goods. Of any other, only what the hall was told: each trial draws who holds it from all that a place of that kind may be and that fits the words ("a band of wolves"), each grain as likely as another, and only the goods the hall has heard of lie there. The screen then says "about", and names what may come home without a count.
- **What it says.** How many were won (a sneak that slipped out with a load, and a place found empty, count as won), turned back and lost. How many were struck down, the usual count and the most in any trial. What came home in at least half of them. And whatever the trials say, the worst case: how many dwarves and animals go, what they wear and carry is worth, and how many grown dwarves stay.
- **What it cannot tell, it says too.** With no trial lost: "No try lost them all. A chance under one in 16 may not show." A greater chance than that would have shown a loss 19 times in 20 (`lossAtMost`; one in 4 after twelve trials). A clean count is never shown without it, and never as a certainty; nor does it say that one in 16 *is* lost, which of a safe raid is as untrue.
- **Whether it pays.** What the middle one of the trials that brought anything is worth, and how many brought anything (`hauls`, `middleHaul`): "About 340 ☼, in 41 of 48 tries." It is the trial's whole load, so among the mounds, where many different things may come home and each in fewer than half of the trials, it is more than the goods named add up to. Beside it what as many dwarves make at home in the days (`HOME_DAY_WORTH`). Where it is less, or most trials brought nothing, the screen says that it is a poor trade, and where the hall lacks the good, that it is one worth making. A place that has not answered for dead of ours, or has one of ours in its cage, gets the figures and no verdict: nobody weighs that against a wage.
- **Who is left.** How many soldiers stay to guard the hall, and in the bad colour when those who go have more than half of its fighting skill.
- **Asked twice.** When one trial in `ODDS_ASKED_ONE_IN` or more was lost, the odds are asked once more before the party goes. A party that always turns back is never lost, however many it leaves there, so they are asked too when no more than one trial in `HOPELESS_WON_ONE_IN` was won and usually one in `HOPELESS_GONE_ONE_IN` of the party or more did not come home, the dead, the lost and the taken together; not before `TRIAL_FIGHTS` have run. It is one question, once for an order, and stops nobody.
- **What it never says.** Who falls, where a thing lies, or anything of a place the hall has not been told.

**Is it honest?** Measured with real fights on the seeds of real raids beside the trials of the screen (`test/perf/t1652_honesty.test.ts`, `test/perf/t1654_worth_honesty.test.ts`). Over 100 orders on every kind of place, the share won after 48 trials is always within two in twelve of the truth, a loss shown one time in five is one in five, and "a chance under one in so many" holds on 99.6% of screens. The worth was measured as the sum of the goods that came home in half of the trials: within a quarter of what the middle raid brings for 43 orders of 48, and too little where it was off, as among the mounds. Since T-1694 it is the middle haul: for the three of the hardest orders that bring anything at all as a rule (a sneak on mounds by six and by seven, one on a hoard drake) it shows 408, 485 and 2,296 ☼, and the middle raid that brought something brought the same (48 raids each; the 48 orders have not been measured again). One raid in eleven brought less than half of the worth shown, most of them because they turned back.

It is the screen's alone: in no save and no command, and it draws on no stream of the hall. The order the screen opens with is tried at once; any other must stand still for `TRIAL_PAUSE_MS` before its trials start; another order drops them, and one looked at before is as it was left until the screen closes. The trials run on threads of their own ([architecture](../01-architecture/architecture-overview.md) § Extension points). Those are made ready when the panel of the raids is opened, with a fight each that nobody hears, since a thread's first fight takes the longest; they go when no fight has been asked for in `FIGHT_REST_MS`. While trials are to come the screen is drawn four times a second (`CALM_FRAME_MS`, [24](24-ui-and-input.md)) instead of sixty, and at once when a key is pressed or a trial ends: drawing had taken a whole core from them.

A trial is not ended before the fight is over, even with every holder down: who bleeds, who is found in the cage and what is carried out are settled in the 20 to 45% of a won storm on a hold that follow (T-1715).

### The fight

A raid is fought on a small map by the rules of [16](16-combat.md), [17](17-health-and-medicine.md) and [18](18-threats-monsters-and-raids.md), with the dwarves who went and what they wore. It is a pure function of its record (`PocketInput`): worked out again from the record it is the same fight. What follows is only where they go and when, what wakes whom, and what they carry off.

**The hour.** A storm goes in at 6, when what hunts by day is up and what hunts by night (`nocturnal`, and every beast of the caverns) is asleep. A sneak goes in when the holders sleep: at 6 where all of them sleep by day, else at 22.

**The cave.** An open hillside in the south, where the party comes on. Ramps lead down into a mouth, a bent passage to a fore chamber, and from it to a second chamber and, in half the caves, a third. The holders lie about the middle of one of the inner chambers with the heap of bones behind them, never the fore chamber. What the rock bears shows in the walls of the deepest chamber. Under a volcano a ramp goes down from there to a low chamber with a pool of magma that does not move, and the newts sit by it. The ground is drawn on `hash(place's seed, 'places.ground')`: the same cave on every visit.

**The camp.** Bandits and goblins camp alike: open ground, and on it a ring of stakes, 20 × 16, with two gaps and no gate, one gap three tiles wide and one of a single tile, one in the south and one in a side. Inside are a fire in the middle, a tent with the hoard, a pen in a corner, a cage, and four to six tents of hide to sleep in, open to the fire. Stakes and the backs of tents stop sight. The place's seed says which hand it lies to, which gap is the wide one and where the tents stand (`src/systems/sorties/ground-camp.ts`). A storm makes for the wide gap and fights the first holder it sees on the way; a sneak comes by the narrow one.

**The hold.** A wall of stone without and logs within, 30 × 26 and two thick, with a walk on top behind battlements, and one gate of ironwood, in the south or in a side. Inside: a yard with a fire, a roofed hall with a cellar under it, three huts, a pen for the trollkin, cages, stairs of earth up to the walk, and a small door in the north. The place's seed says which hand it lies to (`src/systems/sorties/ground-hold.ts`). Nobody comes in until the wall is opened or gone over:

- **A keg, or a burst rune.** The party waits out of bowshot. The quickest runs to the gate with it, sets it (`KEG_SET_TICKS`), lights it (`KEG_FUSE_TICKS`) and runs. If he falls, the nearest takes it on. The gate and the walk over it go up, and who stands there with them. Then the party runs in.
- **Axes.** Three hew at the gate, `HEW_GATE` ticks of one, a miner as `DIG_MINER` of them, with the archers over their heads.
- **Ropes.** By night, on the side away from the gate. They lie in the grass until whoever goes round on the wall is `ROPE_CLEAR_TILES` off, for `ROPE_WAIT_TICKS` at most, and are up in `ROPE_TICKS`. They leave by the way they came, or by the gate once the hold is theirs.

Of a hold's people:

- **Arms.** The best goes out with the raids. Who stays at home has arms `HOLD_ARMS_BELOW` grade below a raider's; its captains have not.
- **By day** every archer is on the walk, two stand at the gate and the rest are in the yard and the hall. **By night** two archers go round on the walk, two watch the gate, two stand before the hall (`HOLD_DOOR_WATCH`), and the rest sleep. A hold that is wary is up at all hours. The trollkin are always in their pen.
- **The alarm.** One captain and most of those with blades take their stand behind the gate, well back from it: they have heard of kegs. The second captain keeps the hall, with one in `HOLD_HALL_GUARD` of the blades. After `PEN_TICKS` somebody lets the trollkin out. Nobody goes farther than `HOLD_LEASH` from his post.
- **The walk.** An archer on it shoots at whoever he can see within `WALK_SHOT_TILES`, and goes along it when he sees nobody for `WALK_IDLE_TICKS`. Nobody below can shoot back up at him. The squad with the fewer blades goes up after them, and its crossbows stay there and shoot down into the yard. An archer with a dwarf within `WALK_NEAR_TILES` on the walk fights as any other.
- **The small door** opens when the first of them runs.

A hold is given more time than other places: the party turns at `HOLD_TURN_TICKS`, loads until `HOLD_TAKE_UNTIL`, and the fight ends at `HOLD_MAX_TICKS`. `HOLD_TICKS_PER_HALL_TICK` of its ticks are worked out in one of the hall's.

**What a captain carries.** One hold in four has a thing with a name, and one of its captains has it in his hand or on him, as a captain who comes to the hall may ([18](18-threats-monsters-and-raids.md) § Artifacts in captains' hands). When goblins have one of the hall's own, it is that one, the longest away first, and a hall that has scouted the place knows it. It comes home when he falls and the party can take it, and its line in the grudge book is struck. If he keeps it, it is where it was before: away.

**The old hall.** A gate in a hillside, a passage, and behind it a hall with its hearth cold, four rooms, two of them shut by fallen stone, and a stair down to the vault, before which the roof has come in. Six places in it have old traps, falling stones or blades. The dead lie in the hall and the rooms. The party looks to its feet, digs, and looks again.

- **Traps.** One in two is still armed (`GROUND_PERILS.traps`), as the place's seed has it. Every `TRAP_LOOK_TICKS`, with a miner along `miner` times as often, each dwarf looks at those within `TRAP_LOOK_TILES`, and sees one with the chance `TRAP_SEEN + TRAP_SEEN_LEVEL × level` in a thousand, the level his better of mining and mechanics, twice that in a sneak. One seen is taken apart by the next to pass. One not seen goes off as the hall's own do ([19](19-defense-and-traps.md)), once. What went off or was taken apart is so on the next visit.
- **What is shut.** A fall is a number of ticks of digging, `DIG_VAULT` before the vault and `DIG_ROOM` at a room. As many as `DIGGERS_MOST` dig at one, and a miner digs as `DIG_MINER` of them; a place at the vault is kept for him. A sneak digs softly, at `DIG_SOFT_PERCENT` of that. What was dug stays open.
- **Who is there.** Half of them have blind stalkers, which came up out of the deep and sleep by day. The others have their own dead. These lie as bones until dusk, so that a storm, which goes in at sunrise, has the day; at dusk they are all up. A sneak goes in after dark, and they are up already. At sunrise whichever stand lie down again: the place is not taken then, nor where they never rose (`dead_lie`: "7 of its dead lie there still."), and the log, the panel and the tale's count name the same number of them, who are there the next time. When all have been struck down nobody is there for good.
- **The story.** Each has one: who dug it, how long it stood, how it fell, and what the last page of its book says. It is drawn on `hash(S, 'places.story', region id, name)` from [tales.md](../03-content/tales.md), and how it fell goes by who is there. The hall reads it with the place once that is known, and the last page when the vault is open. One of the player's own has its true name and year, and a page.

**The barrow field.** Grass, and three to six mounds in two rows, each a chamber of stone with one of the dead in it and what lies with him. The party opens one after another from its south side (`DIG_MOUND`). By day, whoever lies in it gets up as it is opened, and the fight is with one at a time. None is opened after the tick `MOUND_UNTIL`, nor while fewer than `MOUND_FIT_PERCENT` of the fighters are unhurt. A sneak digs softly by night, and he sleeps on unless he hears it; found out, the party runs with what it holds. A mound opened is open for good, and one whose own dead was not slain has him up on the next visit.

**The lair.** One great beast, and behind it its heap. The black hound does not live alone: two are at home (`LAIR_HOLDERS`). That of most is a chamber deep under a hill; the hill giant, the iron boar, the roc and old root (`liesUnderTheSky`) have a ring of crags. A storm finds it as its hours have it. It does not run while it is at home (`Hostile.cornered`), it takes no more prisoners than any beast, and when it lies dead the trophy is cut first. A sneak finds it asleep and passes it to get at the heap, and it hears `LAIR_EARS` times as well as any other beast, and gold clinks: whoever carries of the heap is as loud as one in metal; if it wakes, the party runs. Nobody can bar its way, and a dwarf who runs may be caught. While the beast is at the hall its lair is empty.

**While the beast is out.** An order to the lair of the very beast that is at the hall is not refused for it (`threat_near`), nor is its muster called off, where no other hostile party is about or warned of. They leave by the edge farthest from it. The beast is at home `LAIR_HOME_DAYS` after it has left the hall (`backAt`), whether its days were up or it was driven off or sated. Who is at home is looked at when the party comes to the lair, not when it leaves: is the beast still out then, they find the heap and nobody by it; is it at home, they have it to do with, and one that has been home for less than a day is awake, for a sneak too. The fight is worked out in the day after that. A party that took of the heap while the beast was out is told of as any other (`PlaceSacked`, with `out`), and the beast comes for what is gone ([18](18-threats-monsters-and-raids.md) § Great beasts, A lair robbed).

The send screen says when it leaves, that it is home a day after, how far the lair is, and who would be there first, `LAIR_MUSTER_TICKS` reckoned for the muster; its trial fights are those of an empty lair or of the beast at home accordingly.

**At home.** On its own ground a great beast does one thing more than at a gate (`HOME_TRAITS`), for whoever comes to fight it there. Once in so many ticks, with one of the party in reach and in sight, it does it: down a *line*, to everybody between it and the nearest of them, or behind him, a tile to either side; or all *round* it. Each takes a blow on some part of him, less his armour and his toughness, with no dodging it; a quarter of a blunt one comes through whatever he has on, or as much as the table says. A shield stops half of a breath. Whoever *reels* strikes no blow for so many ticks; whoever is *slowed* goes at half his pace; and whoever is no better than level 4 with any weapon *runs* from a roar or a howl for so many. A sneak that wakes the beast meets it as before: the party is on its way out. The send screen says which it is, and the tale tells of the first time.

| beast | shape | reach | every, ticks | blow | besides |
|---|---|---|---|---|---|
| hill giant, its club | round | 1 | 40 | 12 blunt | reels 5 |
| hoard drake, its fire | line | 8 | 85 | 32 burn | 50 in a hundred of it through any armour, a shield halves it |
| iron boar, its rush | line | 3 | 50 | 19 blunt | reels 8 |
| roc, its wings | round | 3 | 50 | 20 blunt | reels 15 |
| old root, its roots | round | 4 | 60 | 16 blunt | slowed 30 |
| rime wyrm, its frost | line | 7 | 60 | 40 frost | a shield halves it, slowed 40 |
| dawn troll, its roar and the stones of the roof | round | 8 | 120 | 10 blunt | all of it through any armour, the green run 60 |
| black hounds, their howl | round | 8 | 120 | — | the green run 60 |

**What the place has for them.** Three kinds of place have something of their own that iron does not stop, and something the player can do about it on the send screen (`GROUND_PERILS`). It takes a blow's way past the armour as a great beast's does, and dodging does not help.

| Place | What it does | What helps |
|---|---|---|
| beast cave, stormed | metal rings: when the ticks of the fight, one for each dwarf in metal below ground, come to `noise`, stones fall on one of the party and on whoever is within a tile of him, foe or friend; whoever is hit reels | a miner along (it takes `miner` times the noise); leather; going by stealth |
| barrow field, stormed | the dead one is so cold that every so many ticks all who stand next to him are hurt by it, and slowed | a healer along (once in `medic` times as many ticks); going by stealth |
| old hall | half its old traps are armed | a miner along, or going by stealth: they look oftener, or better |

What helps has its price: the miner and the healer are away from home and may die, leather is worse against everything else, and a sneak brings less. The send screen says each before they go, and the tale tells of the first time.

**The steading.** A yard of 30 × 24 on open ground, with a fence round it, a gate for wagons in the south and a wicket in one side. The Hillfolk have a longhouse with no way in, a store house, a barn to sleep in, pens in a corner and a well. The Wildwood's fence is a ring of living trees. Their houses stand on boards on the level above, with a rail along the rim, and two ramps of logs lead up to them. The place's seed says which hand it lies to and where gate and wicket are (`src/systems/sorties/ground-steading.ts`). By day the guards are about the yard, two of them at the gate; a storm comes by the gate. By night all but the watch sleep in the barn, or up in the house of beds, and a sneak comes by the wicket. At the alarm the Wildwood's come down: from the boards nobody can shoot at what is under them. They are a people at home, as below, with the morale of 80; they keep whom they fell.

**Going in.** The party gathers before the mouth, in the fore chamber and at the holders' door, and goes on when all who can are within `GATHER_TILES` or the first have waited `GATHER_TICKS`. Hands and animals wait at the camp before the mouth. When a fighter has a foe the party goes in, whether all are gathered or not. With nobody in reach for `SEARCH_TICKS` it goes to the nearest holder left.

**Sleepers.** Every `LISTEN_TICKS` a sleeper listens to each dwarf awake on its level, and wakes with the chance `loud × (R + 1 − d) / R` in a thousand, for a distance `d` (at least 1) up to `R`.

| | loud | R |
|---|---|---|
| a dwarf in cloth or leather | `LOUD_SOFT` | `HEAR_TILES` |
| one with a metal shield or any metal armour | `LOUD_METAL` | `HEAR_TILES` |
| any dwarf in a fight or a retreat | `LOUD_FIGHT` | `UPROAR_TILES` |

It sees nothing while it sleeps, and one that is struck wakes. The draws are the fight's own (`hash(fight's seed, 'party')`).

**A sneak.** Nobody strikes a sleeper. Each fighter takes one load: of the hall's own things first, then of what the order names, while any of it lies loose, else of what is worth the most for its weight. Then he goes out to the camp. Nothing is broken out of the rock and no beast is cut up. The first holder to wake wakes all the rest. Then all loads are set down, everybody comes in, and it goes on as a fight.

**A people at home.** Bandits and goblins are a party of 18's in the state `garrison`, with the morale of their kind ([places.md](../03-content/places.md) § Strength) and the gear of 18 § Hostile gear for the region's peril (at least 1), the captain's a tier above. Morale, nerve, breaking and the run for the far edge are 18's. Of their own they have this:

- **Hours.** Two (`CAMP_WATCH`, never more than half of them, and hand-to-hand fighters) stand in the gaps at all hours. By day the rest sit by the fire; by night they sleep in the tents. Where they are wary nobody sleeps, and twice as many stand in the gaps.
- **Posts.** Each has a post and goes for a foe he sees within `GARRISON_LEASH` of it, then back. They follow nobody over the land.
- **The alarm.** The first to see one of the party calls the others. Those who fight hand to hand take their posts within the gap the party is nearest to; captain, archers and hexer stay by the fire.
- **Prisoners.** They want them alive. Nobody strikes one who has fallen. One of them who has no foe beside him and is within eight tiles goes to him, stops his bleeding, binds him (`SEIZE_TICKS`) and drags him to the cage. A blow makes him leave off. Whoever is bound is out of the fight and counts as lost for the order to turn back.

**The watch.** Before the alarm one on watch, and at a wary camp everybody, sees by night only `WATCH_TILES` far. Every `LOOK_TICKS` he looks at each dwarf in sight, and makes one out with the chance `shows × (R + 1 − d) / R` in a thousand: `SEEN_SOFT` for one in cloth or leather, `SEEN_METAL` for one in metal, which gleams. Now and then one on watch has fallen asleep at his post (`WATCH_DOZES`), but not where they are wary. Sleepers in their tents listen as beasts do. After the alarm each sleeper is on his feet in `RISE_TICKS`; a beast is up at once.

**The captive.** A camp may hold one, a man of the Hillfolk or a dwarf, drawn on the place's seed (`CAPTIVE_DWARF_PERMILLE`); the hall's own who were taken there earlier sit with him. A party that wins lets everybody out (`FREE_TICKS`). A sneak does it if its order names `captive`, before it takes anything. The send screen names it by itself when one of the hall's own sits there. The freed walk with the party and come home if anybody of it does.

**Turning back.** The order says at how many down or dead the party turns: at the first, a third, half, or never. It turns in any case at `POCKET_TURN_TICKS`. Then:

1. All loads are set down. The nearest free comrade goes to each who lies there, stops the worst of his bleeding and takes him up (`LIFT_TICKS`). The others stand over them.
2. When all are taken up, nobody is free, or `STAND_OVER_TICKS` have passed, everybody walks for the edge at once. Those with empty hands keep behind those who carry. They strike what is beside them and stop for nothing. One who falls on the way is gone back for.
3. If the people break while the party is leaving, whoever is still on the ground turns round and takes it. Nobody turns his back on a people that runs, whatever his losses. When he falls and some of them stand, the place is not taken: the raid turned back.
4. A beast follows as far as `DEN_LEASH` from its lair, then goes back to it. It does not follow over the land.

Who cannot be taken up is left. Beasts kill him in the end (`left`); a people keeps him (`taken`), and the result has him as he is then, his cage and what he had on. It says why he was not brought away: `beset` (a holder stands over him), `no_arms`, or `time` (the fight's last tick, `POCKET_MAX_TICKS`). A foe that was at a fallen dwarf goes for the one who carries him.

**When no holder stands.** The party has the day and stays until all is done, in this order. Only the rock and what is shut are left alone from `TAKE_UNTIL` on.

1. The bleeding of comrades is stopped, that of one who lies there before that of one on his feet, who stands still for it: by the medic, who also binds and cleans the wounds (`BIND_TICKS`), or without one by whoever is nearest (`STANCH_TICKS`).
2. Those who cannot walk are carried to the camp, and captives are let out. Dwarves whom a people had bound are free the moment no holder stands.
3. The hall's dead are taken up, one to each who has his hands free, those of an earlier raid too. Then its own things that lie there, artifacts first. What was stolen from the hall, or left there by an earlier raid, comes before any other goods.
4. The arms of fallen goblins are laid out (`STRIP_TICKS` each).
5. Goods and arms, as the order names them and then by worth for their weight. An order names a good by its id or its material, or by its sort: `captive`, `arms` (what the fallen had on them), `stolen` (any of the wares), `wand`. Last the beasts are cut up (`PRODUCT_TAKE_TICKS`): what [09](09-hunting-gathering-fishing.md) § Butchery gives, less the meat and the fat.

Then everybody living goes home together, on somebody's back if he must. One who falls last, when the others are off already, is fetched by them, for nobody is there to hinder it. No need of theirs grows past `POCKET_NEED_MOST` at a place, however long the day: nobody lies down to sleep on the way out.

**Loads.** A dwarf carries `CARRY_DWARF` in weight besides what he wears and has in his hands, or one thing alone whatever it weighs. One who is hurt enough to be a patient carries half as much. An animal has room as its order says and is loaded at the camp. Goods lie in piles of one dwarf's load at most. What was the hall's lies among the holders' goods, a body as a load of its own; an animal of ours stands in their pen, and goes with whoever takes its rope. When he falls another takes it. Of what the rock holds a third (`ROCK_LOOSE_PERCENT`, at least one) lies loose. A miner breaks out the rest while anybody has room, one in `ROCK_TAKE_TICKS`. For what the order names, and he has still to break out, hands are kept free: so many of the others take nothing the order names later or not at all. A beast that does not fight, an ember newt, comes alive in a cage: one to a cage, `CAGE_TICKS` to catch, half with a handler, and the weight of its cage. Without a cage it stays. What stands in a pen walks home behind a handler (`LEAD_TICKS` a halter), weighs nothing, and stays where there is none.

**Goods a rule makes.** `arms` is what the fallen of a people leave worth carrying: their weapons and what a captain wore are hacked and bent, and go home as bars of their metal, one to a piece; a captain's own weapon is fine and comes as it is, and so does a hexer's wand with its stone. What is of wood or leather stays. `stolen` is goods of the Hillfolk's and the Mountainhome's wagons, drawn on the place's seed up to that worth: nothing alive, raw, rare or heavy. What a party that won cannot carry stays there, and its tale says so. Of `remains` the count of such a row is the ☼ still there.

**The medic** waits at the camp, and goes in to one who lies bleeding when no holder that is up is within five tiles of him.

Nobody bleeds to death on the road: who comes away has his bleeding stopped, and his wounds bound if a medic came away too.

**Moments.** The fight writes down what a tale needs, with its tick (of the old places besides: a trap sprung or seen, a way dug open, the dead risen or laid down by the sun, a run; of a hold: a keg taken on, the gate down and by what, the first over the wall, the trollkin let out, the walk cleared, the first by the small door): they go in, the first holder wakes and by whom, all are up, a sneak is seen, first blood, who falls and who dies by whom, each holder killed, a watch asleep, the alarm, who is bound by a people and who is let out, a people breaking, the ground held, who is bound and who taken up, turning back, the three best goods taken, and how many came away.

### The tale

The line of the return offers it by a key (24 § Announcements and the log, The tale offered). When the party is home, or when word comes that it is not, the hall tells of it: a tale of six to ten short lines, at most `TALE_LINES_HOLD` of a hold, written once, saved as text and kept for good. Scouts have none, and a place found empty has a short one.

- **What it is made from.** The fight's moments, its sealed end and what the hall knows of the road; never from how the fight looked. So it says nothing that did not happen. It names who fell and to what, who carried whom, who made an end of the last, what woke the first of them, who was left and why.
- **Which lines.** The road, the going in, each who fell, the end, and how many came home are always told. How many came home is told last, however many lines there are. Of the rest the weightiest, while there is room for `TALE_LINES_MOST`; the lesser ones only up to `TALE_LINES_FILL`. Many who fell are told in one line. The lines stand in the order of the fight; one who bled to death is told of where he went down.
- **The wordings** are content: [tales.md](../03-content/tales.md). Each beat has several, and each tale of a hall takes the one after the last tale's, so that a wording comes back only after all of its beat. Where they begin is `seedFor` of the hall's seed and the beat; no stream is drawn on.
- **A settlement**'s holders are guards. The tale says what those did who did not fight, and what the party thought of itself on the road home.
- **An old hall** has its story in the tale, after the road, and the last page of its book when the vault is opened.
- **A name** is said in full once, and after that by the first name.
- **From a raid nobody came home from** the tale is pieced together, and says so first.

**The film.** While the hall works out a fight, what there is to see of it is taken down beside it, tick by tick (`src/app/pocket-film.ts`): the ground, everything that stands, lies or walks there with all that is known of it, and what happens. Only changes are written, as text, content by its string id (`src/core/film.ts`). Left out is what no screen shows: how far one is on his step and which way he found. Who one is, what he can and what he needs is looked at every tenth tick. The film is finished when the fight is sealed. Trial fights are not filmed.

A film is 7 to 34 KB in a save, over the raids of play-test 46 and fights at every kind of place (125 to 2,008 ticks); a steading's and a grove's are the longest. It may be 60 KB at most; the film of a storm on a goblin hold, with some fifty in the fight, is about 78 KB and may be 100.

**The fight again.** Beside the last `TALES_KEPT` tales, and those the player keeps (`KeepTale`, `TALES_PINNED_MOST` at most), the film is saved with what the screen has to know of the end, and the record, packed (`record.ts`), with the digest the fight came to. When a thirteenth is told, the oldest nobody keeps is forgotten, film and record; its tale stays.

The tale's screen ([`menus-and-world.md`](../04-implementation/ui-screens/menus-and-world.md) § A tale) shows it again from the film on a small map of its own, where nothing is fought. So a tale is shown as it was, whatever the rules of fighting have become. The hall stands still behind it, and nothing of it reaches the hall, its log or its save.

A tale from before there were films has only its record, and is fought again from that; so is one whose film cannot be read. The whole fight is worked out first beside the screen: when it does not come to the digest, because the rules of fighting have changed since, the tale is there to read and the screen says that the fight cannot be shown.

**The place** of a tale is dressed for the eye (`src/app/tale-place.ts`, `tale-old-places.ts`): the small map is shown inside a wider land, and what stands and lies there follows from the place's seed (`seedFor(ground's seed, 'places.dress')`), the kind of land it lies in and the season. So a place looks the same each time.

- *Round a cave:* its hill goes on beyond the small map, with the trees, shrubs, pond and snow of the land, and a trodden way up to the mouth.
- *In a cave:* moss, fungi, rubble, a pool; where the holders sleep a nest for each, old bones and somebody who came before; webs where crawlers live.
- *At a camp:* the fire and logs to sit on, beds in the tents, chests, the cage, a torch at each gap. It stands in a clearing, with the stumps of what its stakes were cut from; the wood begins beyond the small map.
- *In a hold* (`tale-hold-place.ts`): the fire, a long table and beds in the hall and the huts, barrels and racks along the walls, chests in the cellar, bones and straw in the pen, torches on the wall. While anybody is up on the walk the picture is seen from over it, and when the gate goes it is on the gate.
- *In an old hall:* a statue on either side of the gate, a cold hearth, what the rooms were furnished with, webs, fallen stone, chests in the vault; the dead where they fell, or the nests of what moved in.
- *On a barrow field:* each mound has a stone by it and a coffin inside; mist between them, and old arms rusting in the grass. Nothing taller than a shrub grows there.
- *In a settlement:* the well, straw in the pens, beds, a store full of goods, torches or lanterns by both ways in; the folk who do not fight round their fire behind the barred door, with a dog or a cat; hens in the yard, who take no side.
- *In a lair:* a bed as wide as the beast, the heap behind it, a floor of bones and one who came for it before. A hoard drake lies on bars of gold and has scorched the floor. A lair under the sky has crags two levels high round it.
- *The light* is the hour's in a mild land. The party sets torches in the ground along its way as it goes, and in the dark two of it carry one; a party that sneaks shows no light until it is heard. Dusk and dawn take three hours in a tale (`TWILIGHT_HOURS`), since an hour of a film is over in two seconds.

The fight reads none of it and comes to the same digest. Nothing that stands is put where anybody of a fight walks.

**The end.** A tale ends on the party as it goes home, not on the empty ground it leaves: the fight's result says at which tick most of them are out in the open and on their way (`going`), and the picture holds there, with the loads and whoever is carried. A fight nobody came away from ends with its last tick.

**The end of a rescue.** When the ground is won and captives are let out after that, the tale ends there: the picture goes to the open cage, at half the pace, and holds a breath after the last of them is out, with the line that says who they are under it. What was taken and who came home stands in the panel. A sneak that opens the cage and has to leave after it shows the cage as it opens, and goes on.

**Whom it was for.** A tale of a place with an open line for the dead in the grudge book names them (`owed`), four at most and then a count: that it was for them where the place fell, and otherwise that it is still not paid for.

**Bound, and let go.** One of the party who was bound and dragged off, and is home all the same because no holder was left, has a line at the tick he is free (`loose`). All who come out of a cage are told in one line: ours by name, others by what they are.

**Its sounds.** The fight is heard as a fight in view at home is ([26](26-audio.md) § Moments), and a pen scratches as each new line is told under it (26 § Interface sounds).

**The odds, measured.** Fights won of twelve, and dwarves dead or left behind in a raid. A raid that slips out with a load has won, as on the send screen. 48 fights a cell over caves of wolves, crawlers, bears and wargs, turning back at a third, one in four of the party with a crossbow, no hands along. Green is Novice, good is level 5, trained Skilled.

| a storm, by the cave's strength | 1 | 3 | 5 | 7 | 9 |
|---|---|---|---|---|---|
| 4 green, leather | 12 · 0.0 | 11 · 0.2 | 6 · 1.0 | 2 · 1.5 | 0 · 1.9 |
| 4 green, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.2 | 11 · 0.5 | 8 · 0.8 |
| 4 good, leather | 12 · 0.0 | 12 · 0.1 | 11 · 0.6 | 5 · 1.0 | 2 · 1.8 |
| 4 good, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.1 | 11 · 0.4 |
| 4 trained, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.3 | 10 · 0.7 | 5 · 1.2 |
| 4 trained, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 |
| 7 green, leather | 12 · 0.0 | 12 · 0.2 | 12 · 0.9 | 8 · 1.7 | 5 · 2.2 |
| 7 green, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.2 | 11 · 0.6 |
| 7 good, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.3 | 12 · 1.0 | 9 · 1.7 |
| 7 good, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.2 |
| 7 trained, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.5 | 12 · 0.8 |
| 7 trained, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 |
| 12 green, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.3 | 12 · 1.0 | 12 · 1.5 |
| 12 green, iron | 12 · 0.0 | 12 · 0.1 | 12 · 0.1 | 12 · 0.1 | 11 · 0.8 |
| 12 good, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.4 | 12 · 0.7 |
| 12 good, iron | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.1 | 12 · 0.2 |
| 12 trained, leather | 12 · 0.0 | 12 · 0.0 | 12 · 0.0 | 12 · 0.1 | 12 · 0.3 |

In steel four or more win nearly every time. The roof takes one of them now and then: 0.4 at most, for twelve who are new to it in a cave of 9.

| a sneak: unseen in a hundred, won, and lost | 1 | 3 | 5 | 7 | 9 |
|---|---|---|---|---|---|
| 4 green, leather | 94 · 12 · 0.0 | 90 · 12 · 0.1 | 77 · 11 · 0.3 | 62 · 8 · 0.9 | 69 · 8 · 0.9 |
| 4 green, iron | 65 · 12 · 0.0 | 60 · 12 · 0.0 | 46 · 12 · 0.0 | 33 · 12 · 0.2 | 38 · 10 · 0.4 |
| 4 good, leather | 90 · 12 · 0.0 | 88 · 12 · 0.0 | 77 · 11 · 0.2 | 60 · 9 · 0.6 | 71 · 8 · 0.8 |
| 4 good, iron | 71 · 12 · 0.0 | 54 · 12 · 0.0 | 40 · 12 · 0.0 | 31 · 12 · 0.1 | 25 · 11 · 0.2 |
| 4 trained, leather | 90 · 12 · 0.0 | 88 · 12 · 0.0 | 77 · 12 · 0.1 | 60 · 11 · 0.3 | 71 · 10 · 0.5 |
| 4 trained, iron | 75 · 12 · 0.0 | 58 · 12 · 0.0 | 46 · 12 · 0.0 | 27 · 12 · 0.0 | 33 · 12 · 0.1 |
| 7 green, leather | 90 · 12 · 0.0 | 85 · 12 · 0.0 | 69 · 12 · 0.3 | 38 · 9 · 1.0 | 50 · 7 · 1.5 |
| 7 green, iron | 65 · 12 · 0.0 | 42 · 12 · 0.0 | 25 · 12 · 0.0 | 15 · 12 · 0.0 | 23 · 12 · 0.3 |
| 7 good, leather | 92 · 12 · 0.0 | 83 · 12 · 0.0 | 77 · 12 · 0.1 | 46 · 11 · 0.5 | 62 · 12 · 0.6 |
| 7 good, iron | 60 · 12 · 0.0 | 48 · 12 · 0.0 | 31 · 12 · 0.0 | 17 · 12 · 0.0 | 12 · 12 · 0.1 |
| 7 trained, leather | 92 · 12 · 0.0 | 83 · 12 · 0.0 | 77 · 12 · 0.1 | 46 · 12 · 0.1 | 62 · 12 · 0.3 |
| 7 trained, iron | 58 · 12 · 0.0 | 48 · 12 · 0.0 | 31 · 12 · 0.0 | 21 · 12 · 0.0 | 23 · 12 · 0.0 |
| 12 good, leather | 90 · 12 · 0.0 | 81 · 12 · 0.0 | 69 · 12 · 0.1 | 40 · 12 · 0.2 | 54 · 12 · 0.4 |
| 12 good, iron | 60 · 12 · 0.0 | 46 · 12 · 0.0 | 31 · 12 · 0.0 | 19 · 12 · 0.0 | 21 · 12 · 0.0 |

**A squad that is merely good, measured.** Seven at level 5 in iron, nobody along if not said, 72 to 144 fights a cell. In a hundred raids: somebody down or dead, and of these somebody dead or left there. "With help" is a miner in a cave and an old hall, a healer among the mounds.

| | by storm | by storm, with help | by stealth | in leather, by storm |
|---|---|---|---|---|
| beast cave of 1 to 3 | 0 · 0 | | 0 · 0 | 1 · 0 |
| beast cave of 5 to 9 | 24 · 10 | 13 · 9 | 7 · 3 | 72 · 66 |
| barrow field | 36 · 9 | 10 · 5 | 2 · 2, and 5 of 12 come home with nothing | 85 · 62 |
| old hall | 22 · 21 | 9 · 8 | 17 · 16 | 67 · 56 |
| bandit camp | 15 · 9 | | 58 · 37 | 77 · 63 |
| goblin camp | 82 · 63 | | 83 · 66 | 95 · 89 |
| lair of a great beast | 94 · 82, and 5 of 12 lost | | 40 · 27, and 9 of 12 come home with nothing | |
| steading, grove | 100 · 98, and 2 to 6 of 12 won | | 87 · 84 | |
| goblin hold | one squad does not win | | | |

What does the harm in the first three is what the place has for them (§ The fight), not who holds it. Before there was such a thing nobody in iron was hurt in a cave of wolves, and one raid in seven or eight had somebody down in the other caves, among the mounds and in the old halls.

**What raids do to a hall over the years, measured.** Five years at peril 2, 24 halls, the same with and without raids. A player who sends one squad where nine trials of ten are won, twice a season at most and never the last guard, makes four or five raids in Years 2 to 5. At the end the hall is as rich as without them (-1,100 ☼ ± 3,300 of 130,000) and as many are alive, and three or four more have died: half a dwarf at the places, one of a fever after, and the others struck down at home. One who goes with every squad and at any odds sends twice as many, brings home a sixth more, and loses five or six more. Places are left in every hall after five years.

The order to turn back, for green dwarves in leather against crawlers (24 fights a cell; won of twelve, and dead or left):

| | at the first | a third | half | never |
|---|---|---|---|---|
| 4 at strength 7 | 0 · 0.8 | 0 · 1.8 | 0 · 1.8 | 2 · 3.7 |
| 7 at strength 7 | 0 · 0.8 | 6 · 2.4 | 8 · 2.5 | 10 · 3.0 |
| 7 at strength 9 | 0 · 0.7 | 2 · 2.9 | 6 · 3.4 | 8 · 4.4 |

Five trained in iron who storm a cave bring home 250 ☼ in the middle of 17 caves by four beasts (50 to 1,770), and 460 with a miner and two mules.

**The first cave, measured.** It is of strength 3 or 4 in the first years. Five green in leather with a medic, turning back at two down, 160 fights a cell and 40 on crawlers; won of twelve, and dead or left:

| | 3 | 4 | 5 | 6 | 7 | 9 |
|---|---|---|---|---|---|---|
| a storm, all four kinds | 12 · 0.5 | 11 · 0.7 | 9 · 1.2 | 5 · 1.3 | 3 · 1.4 | 1 · 1.6 |
| a storm on crawlers | 11 · 0.7 | 9 · 1.1 | 6 · 1.4 | 3 · 1.6 | 0 · 1.7 | 0 · 1.8 |
| a sneak, all four kinds | 12 · 0.1 | 12 · 0.2 | 11 · 0.3 | 9 · 0.6 | 8 · 0.8 | 7 · 1.2 |

So a careful beginner wins it four times in five where crawlers have it, the worst of the four, and nearly always where others do. The next cave, one of 6 or more, he does not.

**Storm or stealth in a cave.** A storm has the whole cave to itself and brings home up to two thirds more. A sneak loses about half as many, and wins where a storm would not: four green in leather win two of three caves of 7 by stealth and one of five by storm. In metal both are won, and a storm brings more.

**The odds at a camp, measured.** 24 fights a cell at peril 2, otherwise as above. In each cell: fights won of twelve, dead, taken.

| goblins, stormed | 6 | 8 | 10 | 13 | 16 |
|---|---|---|---|---|---|
| 4 green, leather | 3 · 0.6 · 0.6 | 0 · 0.6 · 0.8 | 0 · 0.4 · 1.2 | 0 · 0.3 · 1.1 | 0 · 0.6 · 1.2 |
| 4 green, iron | 9 · 0.7 · 0.1 | 6 · 0.8 · 0.4 | 2 · 0.7 · 0.6 | 0 · 0.5 · 0.8 | 0 · 0.4 · 0.8 |
| 4 green, steel | 12 · 0.2 · 0.0 | 7 · 0.6 · 0.3 | 4 · 0.4 · 0.8 | 2 · 0.2 · 0.9 | 2 · 0.3 · 0.8 |
| 4 trained, leather | 12 · 0.6 · 0.0 | 10 · 1.0 · 0.0 | 6 · 0.7 · 0.5 | 2 · 0.4 · 0.9 | 2 · 0.9 · 0.5 |
| 4 trained, iron | 12 · 0.4 · 0.0 | 12 · 0.4 · 0.0 | 10 · 0.6 · 0.0 | 4 · 0.5 · 0.5 | 2 · 0.6 · 0.4 |
| 4 trained, steel | 12 · 0.1 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.4 · 0.0 | 8 · 0.5 · 0.3 | 6 · 0.6 · 0.5 |
| 7 green, leather | 11 · 1.5 · 0.2 | 6 · 1.0 · 0.6 | 6 · 1.5 · 0.6 | 0 · 0.6 · 1.4 | 0 · 1.1 · 1.2 |
| 7 green, iron | 12 · 1.0 · 0.0 | 10 · 1.2 · 0.1 | 8 · 1.2 · 0.3 | 2 · 0.9 · 1.0 | 2 · 0.9 · 1.1 |
| 7 green, steel | 12 · 0.2 · 0.0 | 11 · 0.7 · 0.2 | 11 · 0.7 · 0.2 | 5 · 0.7 · 0.9 | 4 · 0.8 · 1.1 |
| 7 trained, leather | 12 · 0.5 · 0.0 | 12 · 0.8 · 0.0 | 12 · 1.0 · 0.0 | 9 · 1.2 · 0.3 | 6 · 1.5 · 0.4 |
| 7 trained, iron | 12 · 0.2 · 0.0 | 12 · 0.5 · 0.0 | 12 · 0.6 · 0.0 | 11 · 0.8 · 0.1 | 10 · 1.0 · 0.1 |
| 7 trained, steel | 12 · 0.0 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.4 · 0.0 | 12 · 0.5 · 0.0 |
| 12 green, leather | 12 · 1.4 · 0.1 | 12 · 1.6 · 0.1 | 10 · 1.9 · 0.7 | 5 · 1.7 · 1.0 | 2 · 2.0 · 1.4 |
| 12 green, iron | 12 · 0.9 · 0.0 | 12 · 1.4 · 0.0 | 11 · 1.1 · 0.2 | 10 · 1.8 · 0.4 | 6 · 1.7 · 0.8 |
| 12 green, steel | 12 · 0.3 · 0.0 | 12 · 0.9 · 0.0 | 12 · 0.8 · 0.0 | 12 · 0.6 · 0.0 | 12 · 1.1 · 0.1 |
| 12 trained, leather | 12 · 0.4 · 0.0 | 12 · 0.7 · 0.0 | 12 · 0.7 · 0.0 | 12 · 1.4 · 0.0 | 11 · 1.7 · 0.2 |
| 12 trained, iron | 12 · 0.2 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.3 · 0.0 | 12 · 0.7 · 0.0 | 12 · 0.8 · 0.1 |
| 12 trained, steel | 12 · 0.1 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.4 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.4 · 0.0 |

| bandits from Year 3, stormed | 5 | 7 | 9 | 11 |
|---|---|---|---|---|
| 4 green, leather | 10 · 0.6 · 0.2 | 5 · 0.6 · 0.8 | 2 · 0.4 · 0.8 | 0 · 0.5 · 0.9 |
| 4 green, iron | 12 · 0.0 · 0.0 | 11 · 0.1 · 0.1 | 10 · 0.2 · 0.1 | 4 · 0.2 · 0.8 |
| 4 trained, leather | 12 · 0.4 · 0.0 | 12 · 0.4 · 0.0 | 10 · 0.5 · 0.2 | 8 · 0.7 · 0.2 |
| 7 green, leather | 12 · 0.5 · 0.0 | 12 · 0.9 · 0.0 | 10 · 1.2 · 0.2 | 5 · 1.1 · 0.8 |
| 7 green, iron | 12 · 0.0 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.2 · 0.0 | 11 · 0.2 · 0.1 |
| 7 trained, leather | 12 · 0.1 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.4 · 0.0 | 12 · 0.5 · 0.0 |
| 12 green, leather | 12 · 0.5 · 0.0 | 12 · 0.7 · 0.0 | 12 · 1.4 · 0.0 | 12 · 1.3 · 0.0 |
| 12 green, iron | 12 · 0.0 · 0.0 | 12 · 0.2 · 0.0 | 12 · 0.0 · 0.0 | 12 · 0.2 · 0.0 |
| 12 trained, leather | 12 · 0.0 · 0.0 | 12 · 0.3 · 0.0 | 12 · 0.1 · 0.0 | 12 · 0.3 · 0.0 |

Trained dwarves in iron lose nobody to bandits by storm. Before Year 3 the bandits have no leader in iron and no bows: four green in leather win 12, 12, 9 and 4 of twelve by storm against 4, 6, 8 and 10, seven 12, 12, 12 and 10, and in iron hardly anybody is lost.

The squad they are made for, six green in leather in Year 3, 48 fights a cell; won in a hundred, and raids in a hundred that leave somebody in their hands:

| six green, leather | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|
| a storm | 94 · 4 | 81 · 10 | 73 · 19 | 58 · 23 | 40 · 38 | 31 · 35 |
| a sneak | 81 · 15 | 90 · 8 | 79 · 17 | 67 · 33 | 58 · 38 | 67 · 29 |

A camp of Year 3 is 7 to 10 strong, and one within `NEAR_TRAVEL` 5 to 8. By storm the six win three of four near ones and half of the others, and one raid in seven and two in seven leave somebody there.

A sneak, with the unseen in a hundred before the rest:

| goblins, by stealth | 6 | 8 | 10 | 13 | 16 |
|---|---|---|---|---|---|
| 4 green, leather | 54 · 8 · 0.5 · 0.3 | 50 · 6 · 0.2 · 1.0 | 58 · 8 · 0.4 · 0.9 | 50 · 6 · 0.3 · 1.5 | 38 · 4 · 0.7 · 1.6 |
| 4 green, iron | 33 · 8 · 0.4 · 0.7 | 21 · 4 · 0.4 · 1.2 | 38 · 4 · 0.2 · 1.0 | 17 · 2 · 0.2 · 2.2 | 21 · 2 · 0.2 · 2.2 |
| 4 trained, leather | 54 · 11 · 0.4 · 0.1 | 58 · 9 · 0.3 · 0.3 | 62 · 8 · 0.5 · 0.7 | 62 · 8 · 0.1 · 0.8 | 50 · 6 · 0.4 · 1.1 |
| 4 trained, iron | 21 · 12 · 0.5 · 0.0 | 25 · 12 · 0.4 · 0.2 | 38 · 10 · 0.6 · 0.3 | 8 · 6 · 0.3 · 1.4 | 21 · 6 · 0.4 · 1.4 |
| 7 green, leather | 54 · 11 · 1.0 · 0.2 | 42 · 8 · 1.1 · 1.1 | 29 · 6 · 0.8 · 1.5 | 12 · 2 · 1.0 · 3.1 | 29 · 4 · 1.0 · 2.5 |
| 7 green, iron | 8 · 12 · 1.3 · 0.0 | 4 · 10 · 1.4 · 0.2 | 8 · 10 · 1.2 · 0.3 | 0 · 5 · 1.1 · 1.4 | 4 · 4 · 0.8 · 2.5 |
| 7 trained, leather | 58 · 12 · 0.3 · 0.0 | 46 · 12 · 0.6 · 0.0 | 38 · 12 · 1.0 · 0.1 | 29 · 9 · 1.1 · 0.7 | 29 · 9 · 1.2 · 0.8 |
| 7 trained, iron | 4 · 12 · 0.5 · 0.0 | 8 · 12 · 0.7 · 0.0 | 8 · 12 · 0.9 · 0.0 | 4 · 12 · 0.9 · 0.1 | 4 · 11 · 1.4 · 0.2 |

| bandits from Year 3, by stealth | 5 | 7 | 9 | 11 |
|---|---|---|---|---|
| 4 green, leather | 83 · 10 · 0.2 · 0.2 | 54 · 9 · 0.4 · 0.3 | 71 · 8 · 0.1 · 0.4 | 58 · 8 · 0.2 · 0.9 |
| 4 green, iron | 54 · 12 · 0.2 · 0.0 | 38 · 10 · 0.2 · 0.2 | 29 · 8 · 0.3 · 0.4 | 17 · 6 · 0.1 · 0.7 |
| 4 trained, leather | 79 · 12 · 0.0 · 0.0 | 54 · 10 · 0.4 · 0.1 | 67 · 11 · 0.2 · 0.1 | 62 · 10 · 0.3 · 0.4 |
| 4 trained, iron | 42 · 12 · 0.2 · 0.0 | 25 · 12 · 0.2 · 0.0 | 33 · 12 · 0.2 · 0.0 | 25 · 12 · 0.2 · 0.0 |
| 7 green, leather | 54 · 12 · 0.2 · 0.0 | 33 · 10 · 0.9 · 0.1 | 42 · 9 · 0.8 · 0.8 | 62 · 10 · 1.0 · 0.3 |
| 7 green, iron | 12 · 12 · 0.3 · 0.0 | 17 · 12 · 0.4 · 0.1 | 8 · 12 · 0.2 · 0.1 | 17 · 10 · 0.4 · 0.2 |
| 7 trained, leather | 54 · 12 · 0.4 · 0.0 | 29 · 12 · 0.4 · 0.0 | 46 · 12 · 0.4 · 0.0 | 58 · 12 · 0.3 · 0.0 |
| 7 trained, iron | 12 · 12 · 0.0 · 0.0 | 12 · 12 · 0.2 · 0.0 | 4 · 12 · 0.1 · 0.0 | 17 · 12 · 0.2 · 0.0 |

Seven or more in iron are nearly always found out. Green dwarves win oftener by stealth, four of them in leather half their raids where a storm wins none, but against ten or more it costs more of them, to the cage above all. Trained ones win as often either way, and lose a little less by storm. A storm that is won brings home more.

The order to turn back, for green dwarves who storm goblins; won of twelve, and dead or taken:

| | at the first | a third | half | never |
|---|---|---|---|---|
| 7 in leather at 8 | 2 · 0.5 | 6 · 1.6 | 8 · 2.1 | 12 · 1.8 |
| 7 in leather at 13 | 0 · 0.4 | 0 · 2.0 | 1 · 3.3 | 2 · 5.9 |
| 7 in iron at 8 | 2 · 0.3 | 10 · 1.4 | 12 · 1.5 | 12 · 1.4 |
| 7 in iron at 13 | 0 · 0.3 | 2 · 1.9 | 4 · 3.0 | 8 · 4.2 |

Why that sneak does better is measured too: seven green in iron against thirteen goblins, 96 fights a cell.

| | won of twelve | turned back | lost | dead | taken |
|---|---|---|---|---|---|
| storm, turn back at a third | 2 | 10 | 0 | 1.0 | 1.1 |
| storm, never | 7 | – | 5 | 2.1 | 2.0 |
| found out by stealth, a third | 4 | 6 | 1 | 1.0 | 1.9 |
| found out by stealth, never | 6 | – | 6 | 1.6 | 2.9 |

Told never to turn back, the two win alike: it is the order that ends the storm. A storm is met by the whole band as it comes to the gap and has a third down early. A sneak is made out later, when it is near or inside. Neither the narrow gap nor the hour does it: a storm sent by the narrow gap, or by night, won no oftener (48 and 24 fights). So the send screen says when it is the order that ends the trials, where half of them or more turned back: "In 41 of 48 they turned for home when we had told them to. Told to stay longer, they would win some of those and not come home from others."

A wary camp makes out four trained in leather 75 times in a hundred, where a sleeping one does 42 times, and twice as many of them are lost. For a party in iron, which is made out in any case, it is no harder than one asleep.

The region's peril is the goblins' metal, and weighs as much as their number: at peril 1 seven green in iron win nine storms of twelve on thirteen goblins, at peril 2 two, at peril 3 hardly one.

**What a camp brings, measured.** ☼ of goods brought home by seven trained in iron who storm, 48 fights a cell at peril 2, the camp's stolen goods worth 350 ☼ in each (they are worth 200 to 500):

| | 6 | 8 | 10 | 13 |
|---|---|---|---|---|
| goblins, with a medic, a handler and two mules | 490 | 530 | 550 | 500 |
| goblins, nobody along | 450 | 450 | 410 | 360 |
| bandits, with a medic, a handler and two mules | 300 | 300 | 300 | |
| bandits, nobody along | 220 | 230 | 220 | |

A goblin captain who falls instead of running, in one fight of five, adds some 120 ☼ of kit. Four trained in leather who go in by stealth bring some 150 ☼ from either. Whoever is in the cage, and what lies there of the hall's own, comes on top.

**The odds at a hold, measured.** 20 fights a cell at peril 3, at strengths 22, 28 and 34, with a medic, a miner and two to four mules, turning back at a third or at half. In each cell: won of twenty, or for a sneak won or slipped out unseen; dead; bound and taken; and what a party that won or slipped out brought, in ☼. A captain's artifact comes on top.

| trained, one in four with a crossbow | 25 in it, at a third | 25, at half | 32, at a third | 32, at half | 40, at a third | 40, at half |
|---|---|---|---|---|---|---|
| One squad in iron, a keg | 0 · 1.1 · 1.3 | 2 · 1.5 · 1.9 · 2,600 | 0 · 1.4 · 0.9 | 0 · 1.6 · 2.1 | 0 · 1.6 · 0.8 | 0 · 1.9 · 1.8 |
| One squad in iron, ropes | 4 · 0.6 · 1.8 · 2,900 | 4 · 0.9 · 2.4 · 2,900 | 0 · 1.0 · 3.0 | 0 · 1.3 · 3.5 | 2 · 1.0 · 3.0 · 3,000 | 2 · 1.1 · 3.4 · 3,000 |
| Two in iron, axes | 0 · 1.9 · 2.2 | 7 · 2.5 · 2.8 · 4,100 | 0 · 2.0 · 2.5 | 2 · 2.6 · 3.9 · 2,400 | 0 · 2.2 · 2.4 | 0 · 2.8 · 3.5 |
| Two in iron, a keg | 15 · 2.5 · 0.5 · 4,500 | 19 · 2.9 · 0.2 · 4,300 | 4 · 1.9 · 1.9 · 4,100 | 11 · 2.5 · 1.7 · 4,200 | 2 · 2.2 · 1.7 · 4,600 | 3 · 2.8 · 3.0 · 4,400 |
| Two in iron, ropes | 13 · 2.2 · 1.1 · 3,400 | 17 · 2.7 · 1.2 · 3,000 | 7 · 2.4 · 2.6 · 3,400 | 11 · 2.9 · 2.4 · 2,700 | 0 · 2.0 · 3.9 | 2 · 2.8 · 4.2 · 1,900 |
| Two in steel, axes | 13 · 1.9 · 0.8 · 4,700 | 18 · 2.5 · 0.3 · 4,600 | 1 · 1.6 · 2.2 · 4,800 | 9 · 2.8 · 2.0 · 4,300 | 0 · 1.8 · 2.6 | 4 · 2.6 · 3.0 · 4,300 |
| Two in steel, a keg | 17 · 1.4 · 0.5 · 4,900 | 20 · 1.6 · 0.0 · 4,800 | 16 · 1.6 · 0.7 · 4,700 | 18 · 1.8 · 0.5 · 4,600 | 10 · 1.6 · 1.1 · 4,600 | 17 · 2.5 · 0.8 · 4,000 |
| Two in steel at level 10, a keg (48 fights) | 20 · 1.0 · 0.0 · 4,700 | 20 · 1.0 · 0.0 · 4,700 | 18 · 1.7 · 0.3 · 4,600 | 20 · 1.8 · 0.1 · 4,600 | 16 · 1.9 · 0.5 · 4,500 | 19 · 2.1 · 0.3 · 4,200 |
| Two in steel, ropes | 19 · 1.9 · 0.2 · 3,900 | 19 · 2.0 · 0.3 · 3,800 | 15 · 1.8 · 1.0 · 3,300 | 15 · 2.5 · 1.2 · 3,600 | 5 · 1.1 · 2.8 · 3,500 | 10 · 1.9 · 3.4 · 2,800 |
| 4 in leather, ropes, nobody along | 11 · 0.4 · 0.7 · 2,600 | — | 10 · 0.4 · 1.2 · 2,600 | — | 12 · 0.3 · 1.1 · 2,600 | — |
| 6 in leather, ropes, nobody along | 12 · 0.4 · 0.7 · 2,900 | — | 8 · 1.1 · 1.9 · 2,800 | — | 11 · 0.5 · 1.4 · 2,900 | — |

Two squads at level 10 in steel with a keg still pay for the hardest place there is with one or two dead: won 94 times of 100 over the three. A hold is stronger by 2 for each year, so whoever comes late meets the right half of the table.

A keg is worth the most to those who are strong enough to use the way it opens, and the axes do it for them half as often. Ropes do nearly as well and bring less, for all of it goes over a wall by night. One squad has no business there except to steal. Four in leather come away with rings and gems about every second time; a time that goes wrong costs them one or two, most of them bound and taken. When to turn back matters more here than anywhere: two squads can lose a third in the gate before the goblins break. A fight takes 1 to 1.5 s of a common machine, the longest 3 s (design: under 4).

*Masters at arms* go beyond these tables. Six with dodge and armour use up to 20, agility up to 100 and plate of steel win nearly every time against 36 to 59 in a hold, and lose one of them at most. That is the raid, not 16: they pick the day, meet the holders in parts and turn back when they like. The same six at the hall's own gate (36 fights each) lose 0.8 to a raid of 22 and 1.3 to one of 27. A siege of 42 kills 5.1 of them and loots the hall 14 times of 36; one of 54 kills all six every time. Six at 20 in everything lose 0.1, 0.2, 1.6 and all six. What keeps them alive is dodge: with dodge at 8 and the rest at 20, the siege of 42 kills 5.9, and with shield or armour use at 8 it kills 2.0 or 1.7 (T-1713).

The send screen tells the truth about a hold. Of 96 fights on the seeds of real raids and 96 on those of trials, on the ground of one hold each at strength 28, won or slipped out: two squads in steel with a keg 56 and 59, with ropes 82 and 83, two in iron with a keg 90 and 88, four in leather 57 and 54. Seven either way would be chance. The rows are not to be held against each other: the iron squads turned back at half and the steel ones at five down, and one hold's ground is not another's.

**The odds at an old hall, a barrow field and a lair, measured.** 24 fights a cell (48 for three blind stalkers and for 4 or 5 mounds, 12 for six stalkers; at a lair 12, stormed 48, and won of 48), otherwise as above, nobody along. In each cell of a storm: won of twelve, dead, ☼ brought home. A sneak has the unseen in a hundred before that; at a lair it has them in place of the won.

| old hall, stormed; barrow field, stormed | 3 blind stalkers | 6 blind stalkers | 8 dead | 12 dead | 3 mounds | 4 or 5 mounds | 6 mounds |
|---|---|---|---|---|---|---|---|
| 4 green, leather | 9 · 0.9 · 150 | 0 · 1.4 · 0 | 0 · 1.2 · 0 | 0 · 2.2 · 0 | 1 · 1.7 · 10 | 2 · 1.5 · 30 | 3 · 1.6 · 70 |
| 4 green, iron | 12 · 0.1 · 450 | 8 · 0.8 · 110 | 12 · 0.2 · 500 | 12 · 0.2 · 600 | 3 · 1.2 · 110 | 2 · 1.2 · 80 | 2 · 1.2 · 80 |
| 4 green, steel | 12 · 0.2 · 440 | 11 · 0.2 · 310 | 12 · 0.2 · 500 | 12 · 0.2 · 600 | 8 · 0.4 · 290 | 5 · 0.6 · 200 | 5 · 0.7 · 200 |
| 4 good, leather | 11 · 0.6 · 290 | 0 · 1.2 · 0 | 5 · 1.0 · 50 | 0 · 1.6 · 0 | 6 · 1.3 · 150 | 3 · 1.5 · 80 | 5 · 1.5 · 120 |
| 4 good, iron | 12 · 0.2 · 410 | 11 · 0.4 · 240 | 12 · 0.2 · 470 | 12 · 0.2 · 600 | 10 · 0.4 · 330 | 5 · 0.8 · 190 | 4 · 0.8 · 160 |
| 4 trained, leather | 12 · 0.4 · 310 | 3 · 1.2 · 10 | 10 · 0.7 · 280 | 2 · 1.2 · 20 | 10 · 0.5 · 350 | 7 · 1.0 · 250 | 6 · 1.2 · 210 |
| 4 trained, iron | 12 · 0.1 · 460 | 12 · 0.2 · 290 | 12 · 0.1 · 510 | 12 · 0.2 · 570 | 10 · 0.2 · 360 | 8 · 0.4 · 360 | 8 · 0.4 · 360 |
| 4 trained, steel | 12 · 0.1 · 440 | 12 · 0.2 · 320 | 12 · 0.1 · 500 | 12 · 0.2 · 570 | 12 · 0.0 · 410 | 10 · 0.1 · 490 | 12 · 0.1 · 600 |
| 7 green, leather | 12 · 0.8 · 440 | 1 · 2.5 · 10 | 9 · 1.3 · 320 | 1 · 2.2 · 0 | 6 · 1.7 · 170 | 6 · 1.8 · 200 | 2 · 1.8 · 110 |
| 7 green, iron | 12 · 0.2 · 480 | 12 · 0.5 · 370 | 12 · 0.3 · 550 | 12 · 0.2 · 720 | 10 · 0.5 · 350 | 10 · 0.4 · 370 | 10 · 0.5 · 370 |
| 7 green, steel | 12 · 0.2 · 490 | 12 · 0.2 · 410 | 12 · 0.3 · 540 | 12 · 0.2 · 730 | 12 · 0.1 · 410 | 12 · 0.0 · 530 | 12 · 0.1 · 500 |
| 7 good, leather | 12 · 0.3 · 480 | 11 · 1.7 · 120 | 11 · 0.8 · 470 | 4 · 1.8 · 90 | 11 · 0.6 · 380 | 10 · 0.8 · 360 | 8 · 0.9 · 370 |
| 7 good, iron | 12 · 0.2 · 480 | 12 · 0.2 · 410 | 12 · 0.2 · 560 | 12 · 0.3 · 700 | 12 · 0.1 · 400 | 12 · 0.1 · 480 | 12 · 0.0 · 490 |
| 7 trained, leather | 12 · 0.2 · 480 | 12 · 1.2 · 240 | 12 · 0.5 · 530 | 9 · 1.2 · 310 | 12 · 0.2 · 390 | 12 · 0.4 · 500 | 12 · 0.4 · 490 |
| 7 trained, iron | 12 · 0.2 · 490 | 12 · 0.2 · 410 | 12 · 0.2 · 560 | 12 · 0.4 · 690 | 12 · 0.0 · 410 | 12 · 0.0 · 540 | 12 · 0.0 · 530 |
| 7 trained, steel | 12 · 0.2 · 490 | 12 · 0.2 · 400 | 12 · 0.2 · 560 | 12 · 0.3 · 690 | 12 · 0.0 · 410 | 12 · 0.0 · 580 | 12 · 0.0 · 600 |
| 12 green, leather | 12 · 0.2 · 490 | 9 · 1.8 · 280 | 12 · 0.8 · 560 | 10 · 2.1 · 480 | 10 · 1.6 · 340 | 10 · 1.7 · 370 | 10 · 1.5 · 400 |
| 12 green, iron | 12 · 0.1 · 490 | 12 · 0.3 · 430 | 12 · 0.1 · 590 | 12 · 0.2 · 770 | 11 · 0.1 · 380 | 11 · 0.3 · 400 | 11 · 0.1 · 410 |
| 12 green, steel | 12 · 0.2 · 490 | 12 · 0.3 · 430 | 12 · 0.1 · 580 | 12 · 0.2 · 770 | 12 · 0.0 · 410 | 12 · 0.0 · 520 | 12 · 0.0 · 530 |
| 12 good, leather | 12 · 0.1 · 490 | 12 · 1.1 · 410 | 12 · 0.5 · 580 | 12 · 1.3 · 710 | 11 · 0.5 · 380 | 12 · 0.7 · 460 | 11 · 0.6 · 490 |
| 12 good, iron | 12 · 0.1 · 490 | 12 · 0.3 · 430 | 12 · 0.1 · 580 | 12 · 0.2 · 770 | 12 · 0.1 · 400 | 12 · 0.1 · 480 | 12 · 0.0 · 470 |
| 12 trained, leather | 12 · 0.2 · 490 | 12 · 0.8 · 430 | 12 · 0.2 · 590 | 12 · 0.7 · 760 | 12 · 0.1 · 410 | 12 · 0.2 · 530 | 12 · 0.2 · 520 |
| 12 trained, iron | 12 · 0.1 · 490 | 12 · 0.2 · 430 | 12 · 0.1 · 590 | 12 · 0.3 · 770 | 12 · 0.0 · 410 | 12 · 0.0 · 540 | 12 · 0.0 · 530 |
| 12 trained, steel | 12 · 0.2 · 490 | 12 · 0.3 · 430 | 12 · 0.1 · 590 | 12 · 0.2 · 770 | 12 · 0.0 · 410 | 12 · 0.0 · 600 | 12 · 0.0 · 650 |

| the same, by stealth | 3 blind stalkers | 6 blind stalkers | 8 dead | 12 dead | 3 mounds | 4 or 5 mounds | 6 mounds |
|---|---|---|---|---|---|---|---|
| 4 green, leather | 23 · 8 · 0.9 · 130 | 0 · 0 · 2.2 · 0 | 0 · 11 · 1.0 · 210 | 0 · 8 · 1.0 · 110 | 88 · 10 · 0.0 · 260 | 94 · 11 · 0.0 · 260 | 88 · 10 · 0.0 · 270 |
| 4 green, iron | 0 · 12 · 0.2 · 430 | 0 · 6 · 0.4 · 150 | 0 · 12 · 0.1 · 510 | 0 · 12 · 0.1 · 630 | 67 · 8 · 0.0 · 210 | 67 · 8 · 0.0 · 230 | 58 · 7 · 0.0 · 220 |
| 4 good, leather | 19 · 10 · 0.6 · 230 | 17 · 2 · 1.7 · 30 | 0 · 12 · 0.4 · 370 | 0 · 11 · 1.0 · 180 | 96 · 12 · 0.0 · 270 | 92 · 11 · 0.0 · 260 | 92 · 11 · 0.0 · 270 |
| 4 good, iron | 0 · 12 · 0.2 · 420 | 0 · 11 · 0.2 · 310 | 0 · 12 · 0.1 · 510 | 0 · 12 · 0.2 · 610 | 71 · 8 · 0.0 · 230 | 71 · 8 · 0.0 · 240 | 54 · 6 · 0.0 · 230 |
| 4 trained, leather | 19 · 12 · 0.4 · 300 | 17 · 4 · 1.2 · 60 | 0 · 12 · 0.1 · 490 | 0 · 12 · 0.3 · 460 | 96 · 12 · 0.0 · 270 | 92 · 11 · 0.0 · 260 | 92 · 11 · 0.0 · 270 |
| 4 trained, iron | 0 · 12 · 0.1 · 430 | 0 · 10 · 0.3 · 270 | 0 · 12 · 0.1 · 510 | 0 · 12 · 0.1 · 620 | 71 · 8 · 0.0 · 220 | 69 · 8 · 0.0 · 230 | 62 · 8 · 0.0 · 220 |
| 7 green, leather | 23 · 12 · 0.5 · 450 | 8 · 1 · 2.8 · 30 | 0 · 12 · 0.9 · 500 | 0 · 12 · 1.2 · 440 | 96 · 12 · 0.0 · 400 | 88 · 10 · 0.0 · 460 | 83 · 10 · 0.0 · 460 |
| 7 green, iron | 2 · 12 · 0.2 · 490 | 0 · 12 · 0.4 · 380 | 0 · 12 · 0.2 · 560 | 0 · 12 · 0.2 · 730 | 62 · 8 · 0.0 · 290 | 52 · 6 · 0.0 · 340 | 42 · 5 · 0.0 · 350 |
| 7 good, leather | 29 · 12 · 0.3 · 470 | 0 · 5 · 2.3 · 60 | 0 · 12 · 0.6 · 540 | 0 · 12 · 1.1 · 510 | 96 · 12 · 0.0 · 400 | 90 · 11 · 0.0 · 460 | 96 · 12 · 0.0 · 480 |
| 7 good, iron | 0 · 12 · 0.1 · 490 | 0 · 12 · 0.3 · 380 | 0 · 12 · 0.1 · 570 | 0 · 12 · 0.2 · 730 | 71 · 8 · 0.0 · 310 | 56 · 7 · 0.0 · 370 | 42 · 5 · 0.0 · 350 |
| 7 trained, leather | 29 · 12 · 0.3 · 470 | 0 · 10 · 1.3 · 230 | 0 · 12 · 0.1 · 570 | 0 · 12 · 0.5 · 680 | 96 · 12 · 0.0 · 400 | 90 · 11 · 0.0 · 460 | 96 · 12 · 0.0 · 480 |
| 7 trained, iron | 0 · 12 · 0.1 · 490 | 0 · 12 · 0.4 · 380 | 0 · 12 · 0.0 · 580 | 0 · 12 · 0.2 · 720 | 62 · 8 · 0.0 · 300 | 60 · 7 · 0.0 · 370 | 62 · 8 · 0.0 · 390 |
| 12 green, leather | 21 · 12 · 0.2 · 490 | 0 · 12 · 1.2 · 350 | 0 · 12 · 0.7 · 580 | 0 · 12 · 1.1 · 750 | 96 · 12 · 0.0 · 410 | 90 · 11 · 0.0 · 610 | 75 · 9 · 0.0 · 740 |
| 12 green, iron | 0 · 12 · 0.1 · 490 | 0 · 12 · 0.1 · 430 | 0 · 12 · 0.2 · 580 | 0 · 12 · 0.2 · 770 | 62 · 8 · 0.0 · 300 | 50 · 6 · 0.0 · 440 | 25 · 3 · 0.0 · 520 |
| 12 good, leather | 19 · 12 · 0.2 · 490 | 8 · 12 · 0.6 · 420 | 0 · 12 · 0.6 · 580 | 0 · 12 · 1.0 · 750 | 96 · 12 · 0.0 · 410 | 88 · 10 · 0.0 · 610 | 83 · 10 · 0.0 · 780 |
| 12 good, iron | 2 · 12 · 0.1 · 490 | 0 · 12 · 0.2 · 430 | 0 · 12 · 0.1 · 580 | 0 · 12 · 0.3 · 770 | 58 · 7 · 0.0 · 300 | 54 · 6 · 0.0 · 450 | 12 · 2 · 0.0 · 500 |
| 12 trained, leather | 19 · 12 · 0.2 · 490 | 8 · 12 · 0.6 · 420 | 0 · 12 · 0.1 · 580 | 0 · 12 · 0.6 · 760 | 96 · 12 · 0.0 · 410 | 88 · 10 · 0.0 · 610 | 83 · 10 · 0.0 · 780 |
| 12 trained, iron | 2 · 12 · 0.1 · 490 | 0 · 12 · 0.2 · 430 | 0 · 12 · 0.0 · 580 | 0 · 12 · 0.3 · 770 | 62 · 8 · 0.0 · 310 | 65 · 8 · 0.0 · 480 | 12 · 2 · 0.0 · 480 |

The dead of a hall are up after dark, so a sneak on them is always seen; four green in leather still win eight to eleven of twelve so, and seven all. By storm the dead rise while they are at work: against eight the four win none and the seven nine, against twelve none and one. In steel a sneak goes as in iron. A sneak among the mounds costs next to nobody his life there; what it costs comes to the hall afterwards: each mound is `BARROW_REP` with the Hillfolk, so that five of them stop their caravans, and the dead come for what is gone.

**What raids are worth to a hall.** They do not make it rich, and are not meant to. Four or five sensible raids in Years 2 to 5 bring some 3,900 ☼ to a hall of 130,000, and cost it three or four dwarves more, most of whom die at home (T-1736; [the years with raids](../../reports/audits/2026-12-26-raids-over-years.md)). A raid is for the captive, the grudge, the truce or the thing a hall cannot make. A place's goods do not grow with the years.

**What an old place pays for.** An old hall asks for iron, not for skill, and for a miner. In iron or steel one raid in five loses somebody to its falling stones, for 400 to 770 ☼, and with a miner one in twelve. In leather, green dwarves win where three stalkers live, and lose one to three of their own where six do or where the dead walk. The mounds ask for enough hands, or a healer. Four in iron win three to eight of twelve by storm, and eleven or twelve with a healer along, who has something hot for them. They pay 410 to 650 ☼ and are paid for at home.

| lair, stormed | hill giant | hoard drake | iron boar | roc | old root | rime wyrm | dawn troll | two black hounds |
|---|---|---|---|---|---|---|---|---|
| 4 green, leather | 0 · 1.4 · 0 | 0 · 3.1 · 0 | 0 · 2.9 · 0 | 0 · 2.9 · 0 | 0 · 1.6 · 0 | 2 · 2.2 · 0 | 0 · 2.5 · 0 | 0 · 3.1 · 0 |
| 4 green, iron | 2 · 1.3 · 10 | 0 · 3.0 · 0 | 3 · 2.4 · 10 | 10 · 2.1 · 10 | 0 · 1.6 · 0 | 2 · 2.3 · 10 | 0 · 2.4 · 0 | 2 · 2.9 · 0 |
| 4 green, steel | 6 · 1.2 · 30 | 2 · 2.8 · 30 | 24 · 1.1 · 140 | 28 · 1.0 · 160 | 4 · 1.5 · 10 | 25 · 1.2 · 280 | 0 · 1.9 · 0 | 4 · 2.2 · 10 |
| 4 trained, leather | 14 · 1.2 · 80 | 12 · 2.5 · 380 | 2 · 2.2 · 20 | 7 · 1.7 · 30 | 3 · 1.5 · 10 | 13 · 1.6 · 140 | 8 · 1.4 · 40 | 38 · 0.9 · 480 |
| 4 trained, iron | 24 · 1.0 · 170 | 10 · 2.4 · 360 | 15 · 1.1 · 150 | 25 · 0.9 · 170 | 15 · 1.1 · 90 | 14 · 1.7 · 120 | 7 · 1.3 · 40 | 40 · 0.8 · 470 |
| 4 trained, steel | 32 · 0.7 · 250 | 25 · 1.7 · 900 | 40 · 0.2 · 440 | 45 · 0.2 · 470 | 39 · 0.5 · 440 | 46 · 0.3 · 760 | 38 · 0.7 · 390 | 47 · 0.4 · 950 |
| 7 green, leather | 13 · 2.3 · 120 | 7 · 4.1 · 260 | 6 · 3.2 · 60 | 5 · 3.5 · 30 | 12 · 2.6 · 50 | 20 · 2.6 · 210 | 0 · 2.9 · 0 | 4 · 3.5 · 0 |
| 7 green, iron | 19 · 1.9 · 200 | 13 · 4.1 · 430 | 24 · 1.6 · 270 | 14 · 2.1 · 100 | 14 · 2.2 · 100 | 25 · 2.5 · 200 | 0 · 2.5 · 0 | 12 · 2.9 · 40 |
| 7 green, steel | 31 · 1.5 · 280 | 18 · 3.0 · 590 | 42 · 0.7 · 520 | 46 · 0.6 · 530 | 30 · 1.6 · 330 | 44 · 0.7 · 730 | 19 · 1.7 · 210 | 39 · 1.7 · 470 |
| 7 trained, leather | 20 · 1.6 · 240 | 27 · 1.7 · 990 | 12 · 1.9 · 140 | 11 · 1.8 · 100 | 21 · 1.5 · 200 | 38 · 1.1 · 520 | 33 · 1.5 · 350 | 48 · 1.2 · 850 |
| 7 trained, iron | 35 · 1.2 · 370 | 31 · 1.6 · 1150 | 40 · 0.5 · 500 | 36 · 0.6 · 400 | 30 · 0.8 · 340 | 41 · 1.2 · 550 | 36 · 1.3 · 380 | 48 · 1.0 · 1000 |
| 7 trained, steel | 48 · 0.4 · 570 | 46 · 0.7 · 2100 | 47 · 0.1 · 680 | 48 · 0.0 · 740 | 48 · 0.4 · 890 | 48 · 0.1 · 1080 | 48 · 0.4 · 780 | 48 · 0.4 · 1230 |
| 12 green, leather | 9 · 3.4 · 80 | 34 · 2.3 · 1250 | 27 · 1.5 · 400 | 5 · 2.8 · 30 | 17 · 1.8 · 200 | 42 · 1.3 · 740 | 3 · 3.4 · 40 | 18 · 3.6 · 380 |
| 12 green, iron | 27 · 2.7 · 300 | 40 · 1.6 · 1570 | 46 · 0.8 · 660 | 41 · 1.0 · 480 | 34 · 1.7 · 430 | 38 · 2.1 · 580 | 4 · 3.9 · 50 | 27 · 2.9 · 560 |
| 12 green, steel | 47 · 0.8 · 600 | 47 · 1.1 · 2270 | 48 · 0.2 · 750 | 48 · 0.3 · 820 | 46 · 0.8 · 960 | 48 · 0.1 · 1120 | 34 · 1.8 · 600 | 46 · 1.9 · 1000 |
| 12 trained, leather | 38 · 1.5 · 450 | 48 · 0.8 · 2030 | 42 · 0.4 · 630 | 29 · 1.1 · 350 | 42 · 0.7 · 650 | 48 · 0.5 · 1020 | 47 · 1.1 · 850 | 48 · 0.6 · 1380 |
| 12 trained, iron | 48 · 0.6 · 610 | 48 · 0.6 · 2100 | 48 · 0.1 · 740 | 48 · 0.3 · 730 | 48 · 0.3 · 750 | 48 · 0.6 · 980 | 47 · 1.0 · 880 | 48 · 0.5 · 1370 |
| 12 trained, steel | 48 · 0.1 · 620 | 48 · 0.2 · 2780 | 48 · 0.1 · 770 | 48 · 0.0 · 920 | 48 · 0.1 · 1070 | 48 · 0.0 · 1120 | 48 · 0.2 · 1000 | 48 · 0.1 · 1420 |

| lair, by stealth | hill giant | hoard drake | iron boar | roc | old root | rime wyrm | dawn troll | two black hounds |
|---|---|---|---|---|---|---|---|---|
| 4 green, leather | 75 · 0.0 · 300 | 75 · 0.2 · 1650 | 42 · 0.6 · 310 | 58 · 0.3 · 290 | 42 · 0.3 · 250 | 67 · 0.0 · 280 | 75 · 0.2 · 390 | 25 · 1.0 · 140 |
| 4 green, iron | 42 · 0.0 · 270 | 25 · 0.6 · 1190 | 33 · 0.6 · 200 | 33 · 0.7 · 150 | 25 · 0.4 · 190 | 58 · 0.0 · 250 | 50 · 0.1 · 310 | 17 · 1.0 · 110 |
| 4 trained, leather | 67 · 0.0 · 290 | 67 · 0.2 · 1550 | 42 · 0.4 · 320 | 50 · 0.2 · 290 | 50 · 0.3 · 290 | 67 · 0.0 · 300 | 75 · 0.1 · 400 | 17 · 0.8 · 110 |
| 4 trained, iron | 58 · 0.0 · 260 | 42 · 0.2 · 1210 | 25 · 0.5 · 220 | 42 · 0.2 · 170 | 42 · 0.4 · 260 | 58 · 0.0 · 250 | 58 · 0.0 · 340 | 17 · 0.8 · 90 |
| 7 green, leather | 42 · 0.0 · 370 | 50 · 0.7 · 1670 | 25 · 1.3 · 320 | 25 · 1.0 · 290 | 17 · 1.0 · 320 | 50 · 0.0 · 340 | 42 · 0.2 · 390 | 17 · 1.7 · 90 |
| 7 green, iron | 33 · 0.0 · 310 | 25 · 0.8 · 850 | 0 · 1.2 · 160 | 8 · 0.8 · 140 | 0 · 0.8 · 110 | 58 · 0.0 · 320 | 33 · 0.0 · 320 | 8 · 1.5 · 130 |
| 7 trained, leather | 58 · 0.0 · 400 | 42 · 0.4 · 1510 | 17 · 1.1 · 300 | 42 · 0.7 · 350 | 17 · 1.1 · 280 | 67 · 0.0 · 400 | 67 · 0.0 · 430 | 17 · 1.2 · 110 |
| 7 trained, iron | 42 · 0.0 · 290 | 33 · 0.4 · 1000 | 8 · 0.6 · 210 | 25 · 0.1 · 170 | 8 · 0.9 · 180 | 50 · 0.0 · 340 | 42 · 0.0 · 310 | 17 · 0.5 · 80 |
| 12 green, leather | 50 · 0.2 · 420 | 8 · 1.0 · 1470 | 8 · 1.3 · 270 | 0 · 1.1 · 310 | 0 · 1.2 · 180 | 25 · 0.1 · 370 | 33 · 0.2 · 430 | 8 · 1.9 · 200 |
| 12 green, iron | 17 · 0.2 · 120 | 0 · 1.2 · 950 | 0 · 0.9 · 50 | 0 · 0.5 · 110 | 0 · 0.9 · 30 | 17 · 0.0 · 200 | 17 · 0.1 · 270 | 8 · 1.7 · 40 |
| 12 trained, leather | 33 · 0.2 · 380 | 17 · 0.1 · 1220 | 0 · 1.1 · 240 | 17 · 0.2 · 430 | 0 · 0.7 · 250 | 17 · 0.0 · 390 | 33 · 0.0 · 370 | 17 · 1.5 · 170 |
| 12 trained, iron | 8 · 0.2 · 140 | 17 · 0.0 · 1170 | 0 · 0.4 · 110 | 8 · 0.3 · 170 | 0 · 0.9 · 150 | 17 · 0.0 · 240 | 8 · 0.0 · 190 | 17 · 1.1 · 70 |

With a medic, a miner and a mule along, seven trained in iron, 24 fights a cell; dead and ☼, by storm and by stealth:

| | 3 blind stalkers | 8 dead | 12 dead | 3 mounds | 4 or 5 mounds | 6 mounds | iron boar | hill giant | dawn troll | hoard drake | two black hounds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| storm | 0.1 · 490 | 0.0 · 590 | 0.1 · 770 | 0.0 · 410 | 0.0 · 580 | 0.0 · 610 | 0.6 · 650 | 1.1 · 440 | 1.4 · 710 | 1.7 · 1470 | 1.0 · 1230 |
| stealth | 0.0 · 490 | 0.0 · 580 | 0.0 · 770 | 0.0 · 300 | 0.0 · 380 | 0.0 · 300 | 0.5 · 200 | 0.0 · 240 | 0.0 · 260 | 0.6 · 1310 | 0.7 · 130 |

At home a great beast is a match for seven in iron: they win about two times of three against the drake, the troll, the giant, the roc and old root, and lose one or two. In steel they win nearly always, and one stays there every second time. Whoever is new to arms has no business in a lair by day but in steel. By stealth nothing of that matters, and so there is a choice.

The two black hounds are no place for thieves: they hear them five times of six. It takes seven who are trained, or four of them in steel, to storm them.

The takings of a lair are with stolen goods worth 400 to 800 ☼ in it, and without what its beast took from the hall.

**The odds at a steading and a grove, measured** with the rules of the front (16: four to a tile, and who stands behind goes round). 48 fights a cell, over places of 8, 10, 12 and 15 guards in equal parts; trained dwarves, one in four with a crossbow, with a medic, a handler and two mules, who turn back at a third. In each cell: won of twelve, dead, taken, ☼ brought home.

| | steading, stormed | steading, by stealth | grove, stormed | grove, by stealth |
|---|---|---|---|---|
| 7 in iron | 6.0 · 1.8 · 0.4 · 940 | 7.0 · 1.8 · 0.6 · 860 | 8.8 · 2.1 · 0.1 · 560 | 10.0 · 1.2 · 0.1 · 810 |
| 7 in steel | 7.8 · 1.8 · 0.3 · 1,100 | 8.0 · 1.8 · 0.5 · 1,170 | 9.5 · 1.8 · 0.1 · 620 | 10.8 · 1.2 · 0.0 · 850 |
| 14 in iron | 11.5 · 1.5 · 0.1 · 2,710 | 12.0 · 2.3 · 0.0 · 2,490 | 12.0 · 2.0 · 0.0 · 1,220 | 11.8 · 1.3 · 0.0 · 1,310 |

No party was lost. By the guards who are there, stormed, won of twelve (12 fights a cell):

| | 8 | 10 | 12 | 15 |
|---|---|---|---|---|
| steading, 7 in iron | 10 | 9 | 5 | 0 |
| steading, 7 in steel | 11 | 10 | 10 | 0 |
| steading, 14 in iron | 12 | 12 | 12 | 10 |
| grove, 7 in iron | 12 | 11 | 10 | 2 |
| grove, 7 in steel | 12 | 12 | 10 | 4 |
| grove, 14 in iron | 12 | 12 | 12 | 12 |

One squad is enough for a small place and not for a full one, so it pays to send scouts. A sneak is seldom quiet: about one in twelve of seven dwarves, and hardly any of fourteen, come away unheard. Steel is of little help against the bows. A grove brings home less, for its goods are light in worth for their weight.

What the send screen shows for the same parties, before scouts, is near this: over the twelve cells it is off by one win in twelve, 0.2 dead and 80 ☼ on average, more often below than above, and no cell by more than 48 fights may be off by chance. It draws the guards from all that such a place may have, so for one of 15 it is too hopeful, for seven who storm it by 4 to 8 wins in twelve. It says itself that the odds may be far off.

## State

```ts
interface SortiesState {         // system 27's serialize(); schemas/system-state.md
  stateVersion: 1;
  places?: HeardPlace[];         // in the order they were heard of; absent: none
  sorties?: Sortie[];            // the oldest first; the last may still be out; absent: none
  grudges?: {                    // § The grudge book; absent: nothing was ever written, noted or counted
    lines?: GrudgeLine[];        // the oldest first; none is ever taken out
    notes?: GrudgeNote[];        // what a party that is still here has done
    small?: number;              // units lost that no line names
  };
  held?: HeldDwarf[];            // § The taken, the longest held first; absent: nobody
}
interface GrudgeLine {
  id: number; kind: string;      // from 1; a row of grudgeKinds
  place: string; tick: Tick;     // the key of the place that has them
  things?: LostThing[]; more?: number;   // the dearest, and how many units besides
  dead?: { id: EntityId; name: string; friends: EntityId[] }[]; killer?: string;   // the killer's species, where one alone did it
  until?: Tick;                  // they are sold on that day
  closed?: { how: 'home' | 'avenged' | 'sold' | 'lost'; tick: Tick };
}
interface LostThing {
  kind: 'item' | 'artifact' | 'animal' | 'body';
  type: string; material?: string; count: number; quality?: number; name?: string; worth: number;
  ownerId?: EntityId; owner?: string; makerId?: EntityId; maker?: string;   // the names, for when they are gone
  who?: EntityId;                // the animal, off the map; whose body it is
  item?: unknown; corpse?: unknown;   // the component as a save has it, until the thing is home
  home?: Tick;                   // when it came home; absent: it lies there
}
interface GrudgeNote { party: EntityId; kind: string; place: string; things: LostThing[]; more: number; dead: { id: EntityId; name: string; friends: EntityId[]; killer: EntityId; species: string }[]; }
interface Sortie {
  id: number;                    // from 1
  order: SortieOrder;            // the fields of SendSortie
  state: 'mustering' | 'leaving' | 'away' | 'waiting' | 'returning' | 'home' | 'lost' | 'cancelled';
  ordered: Tick; since: Tick;    // when its state began
  members: EntityId[]; hands: EntityId[]; beasts: EntityId[];   // who goes; those who came to the muster, after it
  supplies: { meals: number; drinks: number };
  stands?: [EntityId, TileIndex][];   // while they are called: where each is to stand
  until?: Tick;                  // when the time of the muster is up, where the player gave them longer
  gathered?: EntityId[];         // who has come to where they gather now, wherever he is since
  asked?: Tick;                  // since when the player is asked to go without who is missing
  stayed?: EntityId[];           // those of the order who stayed at home
  gate?: TileIndex;              // the tile of the edge they leave and come home by
  left?: Tick; due?: Tick;
  input?: PocketInput;           // the fight's record, until it is told of; absent for scouts and where nobody held the place
  result?: PocketResult;         // its end, SEAL_TICKS after they left, until it is told of
  film?: Film;                   // the film of the fight, from the seal until it is told of
  cages?: EntityId[];            // empty cages of the hall's that went along
  runner?: { tick: Tick; id: EntityId; outcome?: 'won' | 'slipped_out' | 'dead_lie' | 'empty'; hurt: EntityId[]; dead: EntityId[] };
  overdue?: true; stray?: EntityId;
  called?: true;                 // the player called them in from the hills
  out?: true; came?: Tick;       // a lair whose beast was out as they left, until they come there; and when they came
  told?: { outcome: SortieOutcome; tick: Tick; home: EntityId[]; dead: EntityId[]; beasts: EntityId[]; takings?: PocketTaking[] };   // the count at the gate
  tale?: { at: number; beat: string; text: string }[];   // from `told` on, for good; at: the tick of the fight, -1 before it
  fought?: Tick;                 // when they went in, with the tale
  fight?: { record: PackedInput; digest: string; film?: { film: Film; end: FilmedEnd } };       // in place of input and result: the last TALES_KEPT and the pinned; no film: from before there were any
  pinned?: true;                 // KeepTale
}
interface HeldDwarf {
  id: EntityId; place: string; sortieId: number;
  since: Tick;                   // when the hall was told of it
  squad?: EntityId; gate?: TileIndex;   // the squad he was in, and where the party left the map
  ransom?: { good: string; material: string; count: number; asked: Tick };
  due?: Tick; how?: 'bought' | 'freed' | 'walked' | 'sent';   // he is on his way, and when he is at the gate
  arm?: string;                  // the item type of the weapon a trading people keeps
}
interface HeardPlace {
  kind: string; region: number; grain: number; name: string;
  travel: number;                // land travel cost from the hall
  beast?: string;                // a cave's species, or a lair's
  ended?: Tick;                  // an old hall that was the player's own: when it ended
  marks?: { dug?: number[]; quiet?: number[]; spent?: number[] };   // what earlier raids opened, whom they laid to rest, which traps are done with
  goods: { what: string; good?: string; material?: string; count: number; on: string; quality?: number; grave?: number; art?: KeptArtifact }[];
  known: 'rumoured' | 'known' | 'scouted';
  said?: string;                 // the good the hall lacked that it was told for
  learned: Tick; from: 'traders' | 'scouts' | 'loss' | 'tracks' | 'ruin'; civ?: Civ;
  scouted?: Tick;                // when scouts, or a party that fought there, last looked it over
  visits?: number;               // how often a party went there to fight; absent: never
  emptyUntil?: Tick;             // nobody holds it before this: the hall has won there
  backAt?: Tick;                 // a lair: when its beast, gone from the hall, is at home again
  taken?: number;                // a hold: how often the hall has taken it; absent: never
}
```

The system: `SortiesSystem` in `src/systems/sorties/index.ts`, `id '27'`, `order 27`, cadence 1, phase 0, last in `HeadlessGame.standardSystems`. Its tick moves the raid that is not over; with none it does nothing. It is given the world's map (`HeadlessOptions.worldMap`, which a save carries) and the hall's region. A game without a world, a test fixture or a playground, has no places.

## Interfaces

The `interface:check` script compares this section with the code.

### Reader

- `sorties.seen()` — what the hall may be told of every place it has heard of, the nearest first: the state, the days and the way, and by the state the name, the holders and the goods; `sorties.seenPlace(key)` — the same of one. A panel reads these and nothing else.
- `sorties.places()` — the places heard of as they truly are, the nearest first, for the fight, the loot and the estimate; `sorties.place(key)` — one of them
- `sorties.choices()` — what may be sent now: the squads with who of them can go and why the rest cannot, the hands, the scouts, the animals that carry
- `sorties.check(order)` — what is said of an order before it is given: every reason it would be refused with its numbers, what it owes a second yes for, who goes, the days, the supplies counted, what goes along for a hold's wall, the room, the kit's worth. `SendSortie` asks the same and refuses with the first
- `sorties.current()` — the raid that is not over, as the hall knows it; `sorties.sent()` — every one, the oldest first; `sorties.awayAt(id)` — where one who is off the map is, and until when
- `sorties.marchTile(id)` — where one of a raid that is on the map is called to, or -1; 10 and 08 walk it there; `sorties.marchNeeds(id)` — from which marks on one who is called drinks, eats and sleeps before setting out, or null; `sorties.waits(id)` — whether one who is called is there; `sorties.campNeeds(id)` — from which marks on he has it where he is, or null; `sorties.setOut(id)` — whether his party is on its way to the edge; `sorties.rises(id)` — and he is not about his place there yet
- `sorties.lacks()` — the rare goods the hall has none of, `RARE_GOODS` ids (§ What the hall lacks)
- `sorties.strength(key)` — its strength now; `sorties.holders(key)` — who holds it now, by species
- `sorties.taleFight(sortieId)` — what the fight of a tale is watched from: its film and its end, its record and the digest it came to
- `sorties.guesses(key)` — who may hold a place by all the hall has been told, each as likely as the next, for the trial fights
- `sorties.grudges()` — the grudge book, the newest line first, the struck lines among them
- `sorties.lostAt(key)` — the hall's own things that lie in a place now, each with the key `settleGrudges` knows it by and when it was lost; not an artifact that a captain has out with him
- `sorties.held()` — those a people holds, the longest held first: where, since when, the price if one is asked, and the day he is due
- `sorties.callIn()` — what would come of calling in the party that waits in the hills: where, who, how many hurt, the foes seen and how far the nearest is; undefined while none waits
- `sorties.smallLosses()` — how many units were lost that no line names

Besides the reader, `@systems/sorties` exports the plain functions these are made of: `placesInReach`, `drawnPlaces`, `placeStrength`, `foundStrength`, `placeHolders`, `placeTier`, `caveBeast` and `drawHolds`. The system's method `learn`, of a place, a state and who told of it, is the one way a hall learns of a place.

### Commands

`SendSortie { place, way, squads[], members[], hands[], beasts[], first[], turnBack, confirmed[] }`, `CancelSortie { sortieId }`, `PayRansom { dwarfId }`, `KeepTale { sortieId, on }`, `CallInSortie { sortieId }`, `AnswerMuster { sortieId, answer, without[] }`.

### Events consumed

`CaravanAtDepot` (traders' talk); for the grudge book `CreatureDied` (who killed one of ours), `RaidEnded` (a party's losses are written down), `ArtifactGained` (its line is struck), `BeastLeft` (its tracks, and what it took) and `DayPassed` (bandits sell; what becomes of the taken). What is carried or led off the map comes by a call, `services.losses`, before 13 and 18 destroy it.

### Events emitted

`PlaceLearned { place, kind, known, from, civ?, said? }`, `SortieMustering { sortieId, place, way, members[], hands[], beasts[] }`, `SortieCancelled { sortieId, place, why, missing[] }`, `SortieShort { sortieId, place, here[], missing[], until }`, `SortieLeft { sortieId, place, way, dwarves[], beasts[], dueTick, stayed[] }`, `SortieRunner { sortieId, dwarfId, place, outcome, hurt[], dead[], taken[] }`, `SortieWaiting { sortieId, place, kind }`, `SortieReturned { sortieId, place, outcome, home[], dead[], taken[], beasts[], sent, takings[], sought, left[], ours }`, `SortieOverdue { sortieId, place, dueTick, dwarves[] }`, `SortieLost { sortieId, place, dead[], names[], taken[] }`, `StrayCameHome { sortieId, place, animalId }`, `TaleKept { sortieId, on }`, `CaptiveHeld { dwarfId, place, ransom }`, `CaptiveReturned { dwarfId, place, how, days, skill? }` (`how`: `bought`, `freed`, `walked`), `CaptiveLost { dwarfId, place }`, `RansomAsked { dwarfId, place, good, material, count }`, `RansomPaid { dwarfId, place, good, material, count, dueTick }`, `StrangerFreed { place, civ, how, dwarfId? }` (`how`: `stays`, `goes`), `PlaceSacked { place, kind, civ?, beast?, outcome, seen, standing, out?, slain[], loot, mounds? }`, `GraveRobbed { place, graves[] }`, `GrudgeWritten { place, lines[] }`, `GrudgeStruck { place, lines[], how, owners[], makers[], friends[], dead[] }` (`how`: `struck`; `some`, things are home and no line is struck; `sold`). `CorpseCreated` is told of bones that came home, for their burial. `InfectionStarted` is told of a wound that went bad on the road. One who fell dies by 17's kill, with the cause `abroad`; one of the taken who is given up with the cause `held_abroad`.

### Registrations

Panel `sorties` ("Our raids", `[r]`); announcement `PlaceLearned` (note, category `abroad`, a line for each state); announcements of the ten events of a raid, category `abroad`: `SortieShort`, `SortieRunner`, `SortieReturned`, `SortieOverdue` and `SortieLost` are alerts, the rest notes; of the taken and the freed `CaptiveHeld`, `RansomAsked` and `CaptiveReturned` (alerts, the last a line for each `how`), `RansomPaid` and `StrangerFreed` (notes; the last a line for each `how`); `GrudgeWritten` (note) and `GrudgeStruck` (alert, a line for each `how`), category `abroad`.

## Player-facing behavior

- **Log.** "The Hillfolk traders speak of a cave, 3 days to the north-west: [r]."; "The Wildwood traders tell of Cinder Hole, a beast cave, 3 days to the north-west, held by a band of wolves: [r]."; "The Mountainhome traders tell of brimstone in Moth Pit, a beast cave, 8 days to the west, held by a few wargs: [r].".
- **A raid, in the log.** "Our raid on Ash Pit is mustering at the depot."; "Our raid on Ash Pit has left: 6 dwarves and 2 animals. Home by Day 10 of Spring."; "Bergthor Coalvein is at the gate, running ahead of our raid. Ash Pit is taken."; "Our raiding party is home from Ash Pit, and the place is taken: 6 of 6 dwarves and 2 animals. It brings 12 horns, 3 rough amethysts and 3 brimstone, worth 90 ☼.". Each of the dead has a line: "Ketil Ironvein fell on our raid.". Of a lost raid: "A trader's boy has brought word of Ash Pit. Our raid is lost. Dead: Ketil Ironvein."
- **Somebody missing**, in the log: "Halla Wolfstone and Jarl Saltfoot have not come to the muster for our raid on Wind's Rib. The others wait one more day; then it is called off, unless we tell them to go: [r]."; then "Our raid on Wind's Rib has left: 7 of 9 dwarves. Home by Day 17 of Spring. At home: Halla Wolfstone and Jarl Saltfoot.", or "Our raid on Wind's Rib is called off: Halla Wolfstone and Jarl Saltfoot did not come to the muster.". While one of the two auto-pause settings is on, the game stops and asks (§ Somebody is missing of [`ui-screens/menus-and-world.md`](../04-implementation/ui-screens/menus-and-world.md)). Of scouts it says "our look at Wind's Rib", and where nobody has come, that "we" wait. One who only stands his watch is "not free yet"; "has a foe in sight" is said of one who runs or fights.
- **A warning while they are out** (18 § Arrival and warning) says who of ours is not there, once: "11 of ours are away at Wind's Rib, and know nothing of this. They are due on 19 Spring." After their runner has come they are "on the way home from Wind's Rib"; once they are late, "Nobody knows when they will be back." Of a party that waits in the hills nothing is said: it knows.
- **Our raids** (`[r]`; [`ui-screens/panels.md`](../04-implementation/ui-screens/panels.md) § Our raids): who is out and when they are due, the places heard of with what the hall lacks, how the last raids went.
- **The grudge book**, in the same panel and on a page of its own (`[g]`): "Ash's Knuckle has Mette Hearthfist's steel axe. We have the list." In the log, a party that wrote several lines has its gravest line told, and how many more there are: "The grudge book, [r]: Ash's Knuckle owes us for Njal Boarhand and Gerd Embermantle. We do not take silver for that. And 1 more line."
- **One of ours held**, in the log: "Ulf Hollowroot is held at Flintholt. They keep prisoners for the price. A message will come."; "A boy has come from Flintholt with a message. They have Ulf Hollowroot, and want 45 ale. It can be paid in Our raids (r)."; "Ulf Hollowroot is home from Flintholt. The bandits have kept their word. The bandits had Ulf cook for them. It has helped.". At a goblin camp: "Goblins sell nobody. Our raid can bring Ulf Hollowroot home, if one goes in time.".
- **On the roll.** The Dwarves tab lists under the dwarves who is not at home: our raid in one row, and each of the held with "held at Flintholt". Population says how many. Our raids has a part for the held: since when, the price and what the hall has of it, `[p]` to pay, the day he is given up.
- **The far map** (`[w]` there; [`ui-screens/menus-and-world.md`](../04-implementation/ui-screens/menus-and-world.md) § Far places): the same places on the land about the hall, with the road to the chosen one.
- **The tale** (`[t]` in Our raids, or a click on a raid that is over; § A tale there): the tale beside its fight, fought again as often as one likes.
- **The send screen** (`Enter` or `[s]` in either; § Sending a raid there): the order, what is said of it before it is given, the trial fights, the worst case, the reasons it would be refused, the confirmations.

## Tuning constants

They are in `src/systems/sorties/constants.ts`.

| Constant | Value | Unit | Note |
|---|---|---|---|
| `PLACE_WAVE_BUILT` | 5 | wave | the kinds a hall may find; 1 is beast caves alone, 2 the camps of bandits and goblins as well, 3 old halls, barrow fields and lairs too, 4 goblin holds, 5 settlements |
| `SORTIE_REACH` | 12 | travel cost | some 160 regions on a standard world |
| `SORTIE_DAYS_PER_COST` | 1 | days | one way |
| `FIRST_CAVE_TRAVEL` | 3–5 | travel cost | |
| `GIVEN_TRAVEL` | 5–8 | travel cost | a hold, a steading or a grove a journey off, not next door |
| `GIVEN_HOLD_PERIL` | 2 | peril | |
| `FIRST_CAVE_GRAINS` | 500 | grains | three or four hold it in the first years, where another cave has three to six |
| `NEAR_TRAVEL` | 3 | travel cost | |
| `LAIR_HOLDERS` | 2 | black hounds | one alone lost to four green dwarves eleven times of twelve |
| `SCOUT_FRESH_DAYS` | 28 | days | a season |
| `PLACE_TALK_MIN_STANDING` | 0 | standing | |
| `NEWS_NEAR_TRAVEL` | 4 | travel cost | |
| `NEWS_ARMED` | 4 | dwarves | armed members of squads (*unmeasured*) |
| `NEWS_YEAR` | 2 | year | the hall's year from which the traders talk of places to anybody (*unmeasured*) |
| `NEWS_LAIR_YEAR` | 3 | year | a great beast may come to the gate from then on |
| `PLACE_KNOWN_GOODS` | 3 | goods | |
| `LAIR_TRAVEL_LEAST` | 2 | travel cost | |
| `WORN_QUALITY`, `GRAVE_QUALITY` | 0, 0 | quality | |
| `OLD_ART_BUDGET` | 3 | traits | a sealed vault's has more |
| `OWN_ART_MOST`, `OWN_THINGS_KINDS`, `OWN_THINGS_LEAST`, `OWN_THINGS_WORTH` | 2, 5, 25, 600 | things, kinds, ☼ each, ☼ | of a hall of the player's own |
| `OLD_FOLK`, `OLD_YEARS` | 18–90, 12–240 | dwarves, years | in the story |
| `CAVE_CRAWLER_DEEPNESS` | 140 | deepness | |
| `CAVE_CRAWLER_WEIGHT` | 30 | weight | a third of the caves are crawlers' |
| `CAVE_SPIDER_GRAIN` | 700 | grain | three crawlers' caves in ten |
| `CAVE_BEAST_SIZE` | 45 | size | a cave crawler's |
| `CAVE_BEAST_LEAST` | 35 | size | a wolf's |
| `SORTIE_HOME_FLOOR` | 7 | dwarves | grown, who stay |
| `SORTIE_MAX_SQUADS`, `SORTIE_MAX_HANDS`, `SORTIE_MAX_BEASTS`, `SORTIE_MAX_FIRST` | 2, 2, 4, 3 | | |
| `SCOUTS_MAX`, `SORTIE_MIN_FIGHTERS` | 2, 2 | dwarves | |
| `SORTIE_LARDER_KEEP_DAYS` | 14 | days | with less left for those at home the send screen says so |
| `SORTIE_MEAL_DAYS`, `SORTIE_DRINKS_PER_5_DAYS` | 4, 2 | days, drinks | 10's own rates |
| `SORTIE_DAYS_AT_PLACE` | 1 | days | |
| `SORTIE_WINTER_PERIL` | 3 | peril | |
| `RARE_GOODS` | flux, brimstone, iron, halite, tin, silver, gold, diamond, ruby, sapphire, emerald, platinum, bismuth, zinc | | the most wanted first |
| `HOME_DAY_WORTH` | 5 | ☼ a dwarf a day | halls of 11 to 25 dwarves gained 3 to 7 |
| `COME_IN_TICKS` | 600 | ticks | time to be at the depot before the foe |
| `LAIR_HOME_DAYS` | 1 | days | a great beast travels faster than a party on foot |
| `LAIR_MUSTER_TICKS` | 600 | ticks | what the send screen reckons for the muster |
| `CALL_IN_CLEAR` | 20 | tiles | they are not called in into the arms of the foe |
| `CARRY_DWARF`, `BEAST_CARRIES` | 10; mule 30, camel 40, yak 25, horse 20, reindeer 15 | weight | |
| `MUSTER_DAYS`, `MARCH_DAYS` | 2, 1 | days | |
| `MUSTER_NEEDS` | thirst 40, hunger 40, rest 30 | need | the marks of one who is called, above 10's own, since the road is long |
| `MUSTER_WAIT_DAYS` | 1 | days | how much longer they wait at the player's word, and for it |
| `MUSTER_NEAR`, `MUSTER_NEAR_LEVELS` | 20, 3 | tiles, levels | who has come to the edge steps off with the others from so far |
| `MUSTER_SPARE` | 6 | of the party | one in so many may be missing without a question |
| `MUSTER_REACH`, `MUSTER_LOOK_TICKS` | 2, 10 | tiles, ticks | how near its place one must be, and how often it is looked at |
| `SEAL_TICKS` | 1200 | ticks | |
| `RUNNER_DAYS_AHEAD`, `RUNNER_MIN_ROAD` | 2, 3 | days | |
| `OVERDUE_DAYS`, `STRAY_DAYS`, `LOST_DAYS` | 3, 5, 10 | days | after the day due |
| `ROAD_INFECTION_ROLLS` | 5 | rolls | |
| `EMPTY_FOR_GOOD` | 10000 | years | |
| `TALES_KEPT` | 12 | raids | whose fights can be watched |
| `TALES_PINNED_MOST` | 24 | raids | kept besides; 0.4 to 2.5 KB of a save each |
| `TALE_LINES_MOST`, `TALE_LINES_FILL` | 10, 8 | lines | in `tale.ts` |
| `GRUDGE_KEPT` | weapons, armor, clothing, crafts, tools, furniture, containers, metal bars, gems, fossils, skulls | categories | what a line may name |
| `GRUDGE_QUALITY` | 5 | quality | a masterwork is worth a line |
| `GRUDGE_LEAST_WORTH` | 100 | ☼ | what goods without a name, an owner or a masterwork among them must come to |
| `GRUDGE_THINGS_KEPT` | 8 | things a line | |
| `CAPTIVE_DAYS`, `CAPTIVE_MENDS_DAYS` | 112, 20 | days | hoped for; until his wounds have healed |
| `CAPTIVE_WALKS_PERMILLE`, `CAPTIVE_WALKS_AFTER` | 100, 14 | ‰ a season, days | about one in three in a year |
| `RANSOM_PLACES`, `RANSOM_ASK_DAYS` | `bandit_camp`, 6 | kinds, days | |
| `CAPTIVE_RANSOM_MIN`, `CAPTIVE_RANSOM_LEVEL`, `CAPTIVE_RANSOM_MAX` | 300, 30, 600 | ☼ | |
| `RANSOM_GOODS` | ale, cheese, wool and flax cloth, leather, bars of copper, iron, silver and gold | | |
| `CAPTIVE_LEARNS` | bandits `cooking`, goblins `weaponsmithing`, a settlement `animal_care` | skill | one level |
| `CAPTIVE_NEEDS` | hunger 70, thirst 55, rest 65, social 60, comfort 60 | need | |
| `STRANGER_STAYS_PERMILLE` | 600 | ‰ | of the dwarves |
| `SETTLEMENT_HOLD_DAYS` | 28 | days | then he is sent home |
| `GUEST_NEEDS` | hunger 30, thirst 30, rest 40, social 40, comfort 30 | need | with which he comes |
| `STORE_LOT` | Hillfolk 3, Wildwood 5 | caravans' worth of a good | in `steading.ts` |
| `GUARD_SKILL` | Hillfolk 3, Wildwood 2 | level | in `steading.ts`; with the Wildwood at 4 the bows killed some 3.5 of 14, in a few fights |

Those of the reckoning are the app's and the core's (`src/core/reckoning.ts`, `src/app/trial-runner.ts`, `src/app/fight-runner.ts`):

| Constant | Value | Unit | Note |
|---|---|---|---|
| `TRIAL_FIGHTS_ROUGH` | 6 | fights | a rough idea is given from here on |
| `TRIAL_FIGHTS` | 12 | fights | the odds are shown from here on |
| `TRIAL_FIGHTS_MOST` | 48 | fights | |
| `TRIAL_FIGHTS_HOLD` | 24 | fights | the same, at a hold |
| `ODDS_ASKED_ONE_IN` | 3 | one trial in | |
| `HOPELESS_WON_ONE_IN` | 10 | one trial in | no more than so many won: the raid cannot win |
| `HOPELESS_GONE_ONE_IN` | 3 | one dwarf in | so many of the party or more usually do not come home |
| `TRIAL_PAUSE_MS` | 250 | ms | not for the order the screen opens with |
| `FIGHT_SEATS_MAX` | 2 | threads | a third gains nothing on four cores |
| `FIGHT_FRAME_MS` | 8 | ms a frame | where there are no threads |
| `FIGHT_REST_MS` | 60000 | ms | the threads are let go after so long without a fight |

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
| `TAKE_TICKS`, `ROCK_TAKE_TICKS`, `PRODUCT_TAKE_TICKS`, `CAGE_TICKS` | 10, 50, 100, 60 | ticks | |
| `ROCK_LOOSE_PERCENT` | 33 | % | |
| `FALLEN_DAYS` | 56 | days | two seasons |
| `CAMP_WATCH` | 2 | holders | twice that where they are wary |
| `WATCH_TILES`, `LOOK_TICKS` | 7, 10 | tiles, ticks | |
| `SEEN_SOFT`, `SEEN_METAL` | 20, 50 | ‰ a look | |
| `WATCH_DOZES` | 250 | ‰ | |
| `RISE_TICKS` | 5–20 | ticks | |
| `GARRISON_LEASH` | 12 | tiles | |
| `SEIZE_TICKS`, `FREE_TICKS`, `LEAD_TICKS`, `STRIP_TICKS` | 20, 40, 30, 30 | ticks | |
| `POCKET_NEED_MOST` | 36 | | below the lowest at which a dwarf stops for one (10 § Needs) |
| `CAPTIVE_DWARF_PERMILLE` | 250, 500, 500 | ‰ | at a bandit camp, a goblin camp, a hold |
| `HOLD_ROPES` | 2 | | for a sneak |
| `KEG_SET_TICKS`, `KEG_FUSE_TICKS` | 30, 40 | ticks | |
| `HEW_GATE` | 700 | ticks of one with an axe | |
| `ROPE_TICKS`, `ROPE_CLEAR_TILES`, `ROPE_WAIT_TICKS` | 60, 11, 900 | ticks, tiles, ticks | |
| `HOLD_GATE_WATCH`, `HOLD_DOOR_WATCH`, `HOLD_WALK_WATCH` | 2, 2, 2 | | at the gate; by night before the hall, and round on the wall. Without the two at the hall four in leather slipped out 18 times of 20 |
| `HOLD_ARMS_BELOW` | 1 | grade | at 0 two squads in steel with a keg won one storm of eight |
| `HOLD_HALL_GUARD` | 3 | | one blade in so many keeps the hall |
| `HOLD_LEASH` | 8 | tiles | farther, and they run out under their own archers |
| `PEN_TICKS` | 60 | ticks | |
| `WALK_LOOK_TICKS`, `WALK_SHOT_TILES`, `WALK_IDLE_TICKS`, `WALK_NEAR_TILES` | 10, 14, 40, 4 | ticks, tiles, ticks, tiles | |
| `HOLD_TURN_TICKS`, `HOLD_MAX_TICKS`, `HOLD_TICKS_PER_HALL_TICK` | 2,800, 3,600, 3 | ticks | `src/core/pocket.ts` |
| `HOLD_TAKE_UNTIL` | 3,200 | tick of the fight | |
| `TALE_LINES_HOLD` | 12 | lines | |
| `DIG_VAULT`, `DIG_ROOM`, `DIG_MOUND` | 900, 200, 240 | ticks of one digger | |
| `DIG_MINER`, `DIGGERS_MOST`, `DIG_SOFT_PERCENT` | 4, 3, 50 | diggers, diggers, % | |
| `GROUND_PERILS.roof` | noise 600, damage 16, reels 10, miner 2 | | T-1724; at 20 damage a quarter more of them died |
| `GROUND_PERILS.cold` | every 40, damage 4, slows 10, medic 3 | | at 10 damage two raids of three by seven of level 5 failed; at every 60 it was not felt |
| `GROUND_PERILS.traps` | armed 500 ‰, miner 5 | | at 250 iron made an old hall safe; at 700 a quarter of the raids lost somebody |
| `TRAP_LOOK_TICKS`, `TRAP_LOOK_TILES`, `TRAP_SEEN`, `TRAP_SEEN_LEVEL` | 10, 2, 120, 20 | ticks, tiles, ‰, ‰ a level | |
| `MOUND_FIT_PERCENT`, `MOUND_UNTIL` | 50, 1300 | %, tick of the fight | |
| `LAIR_EARS` | 3 | times | |

## Acceptance

`test/unit/sorties/t1648-order.test.ts`: each refusal and the second yes. `test/unit/sorties/t1648-road.test.ts`, on a hall with every system: a raid that wins, one that turns back and one that is lost, each with every dwarf, animal and carried thing accounted for; a hall whose fighters are away a month; a save made in every state plays on the same; a party that waits for a siege to pass; scouts.

`test/unit/sorties/great-muster.test.ts`: thirteen leave though one of them wants something badly at every moment; one in six is left at home without a question, more are asked about.

`test/unit/sorties/t1650-loot.test.ts`: the goods of a place are in the hall or still there, unit for unit, over two raids and a save; a newt comes home in one of the hall's cages; a trader tells of what the hall lacks; who has which thought.

`test/unit/sorties/t1653-send.test.ts` and `t1653-far-map.test.ts`: the panel, the far map and the send screen in both modes; a raid is sent with the keys alone.

`test/unit/sorties/t1646-places.test.ts`: every hall has a cave in reach, two halls on one world find the same places, a later wave moves none, a trader's talk makes a rumour and then more of it, a view holds nothing the hall was not told, a save keeps it all.

`test/unit/sorties/t1651-tale.test.ts`: a tale has six to ten lines, the same each time and no two alike in a row, and says only what the fight holds; a record is packed and unpacked to the same; the thirteenth forgets the first, not one that is kept. `t1651-viewer.test.ts`: the hall is the same to a hash after its tale was watched, in both modes; a fight without a film that no longer comes out as it did is not shown. `t1692-film.test.ts`: a tale out of a save is shown the same, forward and back, after the rules of fighting were changed; a film is under 60 KB; one that cannot be read leaves the fight to be fought again. `t1651-place.test.ts`: a place looks the same each time, in every kind of land nothing stands where the party or the holders walk, a camp's too; a fight looked at through it comes to its own digest and nobody of it falls asleep; the tale ends on the party laden and on its way, and is heard without the hall's moments.

`test/unit/sorties/t1649-cave-fight.test.ts`: a cave is the same ground every time and all of it can be reached, a sneak nobody hears strikes no blow, one that is heard meets them all, turning back saves lives, the takings and what is left add up. `test/unit/sorties/t1655-camp-fight.test.ts`: the same of a camp, who stands where at which hour, a sneak nobody makes out frees the captive, the alarm wakes the rest, a people keeps whom it fells and does not leave its ground, a won camp gives up its captives, arms, stolen goods and beasts. `test/unit/t1645-pocket.test.ts`: a fight is the same however it is worked out, and leaves no trace in the hall.

`test/unit/sorties/t1655-taken.test.ts`, on a hall with the camps of wave 2 switched on: one taken is held over a save, asked for, paid for and home; one is freed by a second raid; one walks in and one is lost; a stranger stays or goes; goblins answer a camp struck and are quiet for one taken; the marks and the winter of the answer.

`test/unit/sorties/t1658-holds.test.ts`: a hold's yard is shut until its gate is open, and then all of it can be come to; its people by day, by night and wary; how strong they come back; a storm with a keg, one with axes, a sneak with ropes; the picture from over the walk; the refusal, the keg gone from the stock, renown once, the hold filled again; the hall's own artifact in the captain's hand and home.

`test/unit/sorties/t1656-grudge-book.test.ts`, on a hall that is robbed with the camps of wave 2 switched on: a thief's mug lies in the camp over a save and comes home the very mug to its owner; the dead are answered for by a camp that falls and by nothing less; bandits sell; an artifact comes back with a captain; small things are counted; without the camps nothing is written; our own dead in a cave are, and their bones come home.

`test/unit/sorties/t1657-old-places.test.ts`: where the three lie and who holds them; what a visit leaves dug, spent and laid to rest; the dead rise by their hour and by their mound; a great beast's loot is a line of the grudge book; a robbed grave's own comes for its things, by night and one at a time, and what a robbed or a slain beast does; the story of an old hall and the tale of each kind.

`test/unit/sorties/t1659-steadings.test.ts`: the yard and who stands in it; the price is asked before it is paid, and not of scouts; two visits of that people's caravan do not come, over a save, and the third does; a caravan of theirs at the depot packs and leaves with nothing left behind; an unseen sneak that takes nothing costs nothing; one taken is sent home after four weeks, unharmed and without his axe; the place as a tale shows it.

`test/unit/sorties/own-things.test.ts`: the hall's own things in a camp's hoard come home with a sneak that reached it, are named in its tale, and stay with one that was driven off; a thing that comes home in part; a sneak with nothing to go for.

`test/unit/sorties/winners.test.ts`: a party that won leaves none of its dead while somebody can carry him; its tale says what goods had to stay; the medic goes to the one who lies there first.

## Extension points

A new kind is rows in [places.md](../03-content/places.md): its lie, strength, holders, ground and goods. A sort of good that is no item or animal needs a rule where the loot is made.
