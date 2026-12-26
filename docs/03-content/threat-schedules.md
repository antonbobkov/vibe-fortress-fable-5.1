# Threat Schedules

**Owner:** content (`threatSchedules`) · **Depends on:** [`../02-systems/18-threats-monsters-and-raids.md`](../02-systems/18-threats-monsters-and-raids.md), [creatures.md](creatures.md), [weapons-and-armor.md](weapons-and-armor.md)

## Renown

Renown is the season's mean ([18 § Renown](../02-systems/18-threats-monsters-and-raids.md); exponential, span `RENOWN_SMOOTH_DAYS` = 28) of the day's goods, trade and people, plus renown earned by deeds:

`goods = (portable non-food + portable food × RENOWN_FOOD_PERCENT / 100) / RENOWN_GOODS_DIVISOR` = `(non-food + food × 0.10) / 700`, each item at its portable value with `RENOWN_PORTABLE_CAP` = 20 marks a unit of weight; `trade = marks traded in the last 112 days / RENOWN_TRADE_DIVISOR` = `/ 400`; `people = dwarves × RENOWN_POP_WEIGHT` = `× 0.2`.

Measured over six years of the three-year script at peril 2 ([renown from portable wealth](../../reports/audits/2026-11-29-renown-from-portable-wealth.md)), at each year's end:

| Seed | Year 1 | Year 2 | Year 3 | Year 4 | Renown 60 |
|---|---|---|---|---|---|
| `playtest-1126-p2` | 9 | 31 (goods 16, trade 8, people 7) | 53 (goods 33, trade 7, people 13) | — (the Year 4 siege leaves no one) | day 376, Year 4 |
| `three-years-p2-3` | 14 | 44 (goods 23, trade 11, people 11) | 52 (goods 30, trade 6, people 16) | 66 (goods 43, trade 7, people 16) | day 388, Year 4 |

## Schedule by peril

`earliest` is the first season the kind may occur; `interval` in days between rolls after the first; `size = min(max, base + renown × perRenown)` rounded; `warning` in days. `—` means never. The rows of perils 2 and 4 are measured over three years of the economy fixture ([raid sizes and renown](../../reports/audits/2026-10-21-raid-sizes-and-renown.md)): at peril 2 thieves 4 to 8 times, bandits of 3 to 5, ambushes of 4 in year 1 rising to the cap of 6, one raid a year (8 to 11 in year 2, 12 to 16 in year 3); at peril 4 raids of 13 in year 1 to the cap of 24 in year 3 and sieges of 22 to 34 in year 2. Every `earliest`, `interval`, `base`, `perRenown` and `max` of perils 0, 1 and 3 is *unmeasured*.

The rows are read at the **schedule peril** ([18 § Schedule peril](../02-systems/18-threats-monsters-and-raids.md)): the region's peril plus one for each `RENOWN_PERIL_STEP` (60) of renown, at most 4. A step, once reached, is kept. A peril-2 fortress at renown 60 reads the peril-3 rows (sieges, raids up to 20, ambushes up to 8, thieves every 20 to 40 days), and at renown 120 the peril-4 rows. A kind that the step makes possible is first possible from the later of its row's `earliest` and the day of the step. A region of peril 0 never steps, and no armed party comes to it: its schedule has thieves and nothing else. Gear tiers stay at the region's peril.

| Region peril | Renown below 60 | Renown 60 to 119 | Renown 120 and over |
|---|---|---|---|
| 0 | 0 | 0 | 0 |
| 1 | 1 | 2 | 3 |
| 2 | 2 | 3 | 4 |
| 3 | 3 | 4 | 4 |
| 4 | 4 | 4 | 4 |

### Thieves (`gloam_snatcher`; `twilight_pass`: two per event)

A thief's size follows the formula above like every kind's; at perils 0 to 3 it is always 1, and at peril 4 a fortress of renown 50 or more draws thieves in pairs (T-1410). `twilight_pass` sends a pair at any peril and renown.

| Peril | earliest | interval | base | perRenown | max |
|---|---|---|---|---|---|
| 0 | year 2 spring | 60–120 | 1 | 0 | 1 |
| 1 | year 1 autumn | 40–80 | 1 | 0 | 1 |
| 2 | year 1 summer | 30–60 | 1 | 0 | 1 |
| 3 | year 1 summer | 20–40 | 1 | 0 | 1 |
| 4 | year 1 spring day 14 | 14–28 | 1 | 0.01 | 2 |

### Bandits (`hillfolk_bandit`; only when Hillfolk reputation < 50)

| Peril | earliest | interval | base | perRenown | max |
|---|---|---|---|---|---|
| 0 | — | | | | |
| 1 | year 1 autumn | 90–180 | 2 | 0.05 | 4 |
| 2–4 | year 1 autumn | 120–240 | 3 | 0.05 | 5 |

### Ambushes (goblin warriors and archers; no warning)

| Peril | earliest | interval | base | perRenown | max |
|---|---|---|---|---|---|
| 0–1 | — | | | | |
| 2 | year 1 autumn | 60–120 | 3 | 0.10 | 6 |
| 3 | year 1 autumn | 40–80 | 4 | 0.12 | 8 |
| 4 | year 1 autumn | 28–56 | 5 | 0.15 | 10 |

### Raids (warning 1 day; never in winter at a region peril ≤ 2)

| Peril | earliest | interval | base | perRenown | max |
|---|---|---|---|---|---|
| 0 | — | | | | |
| 1 | year 2 autumn | 112–224 | 5 | 0.20 | 12 |
| 2 | year 2 spring | 84–140 | 6 | 0.30 | 16 |
| 3 | year 1 autumn | 56–112 | 8 | 0.35 | 20 |
| 4 | year 1 autumn | 42–84 | 10 | 0.40 | 24 |

### Sieges (warning 1 day; goblins plus trollkin; never in winter at a region peril ≤ 2)

| Peril | earliest | interval | base | perRenown | max | trollkin |
|---|---|---|---|---|---|---|
| 0–2 | — | | | | | |
| 3 | year 3 spring | 224–336 | 14 | 0.45 | 32 | 2 + renown / 15, max 6 |
| 4 | year 2 autumn | 168–224 | 18 | 0.50 | 40 | 3 + renown / 12, max 8 |

### Great beasts (warned by the beast's own row; read at the region's peril)

One great beast ([creatures.md](creatures.md) § Great beasts; [18](../02-systems/18-threats-monsters-and-raids.md) § Great beasts). Here `base`, `perRenown` and `max` are not a size but the chance, in thousandths, that a due date brings one: `min(max, base + floor(renown × perRenown))`, and 0 below renown `BEAST_RENOWN_MIN` (30). `rest` is the days after a visit's end in which no other is rolled for. The row is the region's own peril, never the schedule peril. Measured (T-1574, 2,000 halls a peril and biome): 4.4 to 4.6 years between visits at peril 1, 3.3 at 2, 2.7 to 3.2 at 3 and 2.2 at 4.

| Peril | earliest | interval | base | perRenown | max | rest |
|---|---|---|---|---|---|---|
| 0 | — | | | | | |
| 1 | year 4 spring | 112–224 | 0 | 6 | 600 | 448 |
| 2 | year 3 spring | 112–224 | 0 | 10 | 800 | 336 |
| 3 | year 3 spring | 84–168 | 200 | 10 | 900 | 280 |
| 4 | year 3 spring | 84–168 | 300 | 10 | 900 | 224 |

### The dead who rise

One row a kind of dead ([18](../02-systems/18-threats-monsters-and-raids.md) § Party composition, the dead who rise). A row rises at the dusk of a night its `when` names, on a map whose region has its `trait`: `season` is every night of that season, `schedule` the nights that a schedule of 18's names. `count` is read with renown at that dusk, the division rounded down, and `where` is the ground they stand up on, each on a random tile of it; with no such tile that night, none rise. `warned` is the days of warning (`—` none). With `party` `yes` they come as one party of purpose `restless`; with `no` each walks alone. `line` is the string of its announcement.

| id | trait | species | when | where | count | warned | party | line |
|---|---|---|---|---|---|---|---|---|
| `restless_dead` | `old_battlefield` | `restless_dead` | season: autumn | `band` | clamp(2, 8, 2 + renown / 12) | — | no | `announce.restless_rose` |
| `drowned_dead` | `black_mere` | `drowned_dead` | schedule: mist | `shore` | clamp(1, 4, 1 + renown / 30) | 1 | yes | `announce.restless.drowned` |

- The restless dead's count is 2 at renown 0, 4 at 30 and 8 from 72. They go for the nearest dwarf within their sight and near the ground they rose on, and fight whoever they reach; they never loot or flee, and all are laid to rest at dawn. The revenant (18 § The revenant) rises beside them on autumn's first night, and is no row here.
- `band`: the battlefield band, the dry outdoor surface floors `BATTLEFIELD_BAND_MIN`–`BATTLEFIELD_BAND_MAX` (15–40) tiles in from the arrival edge, where 03 lays the old battle's arms.
- The drowned's count is 1 at renown 0, 2 at 30 and 4 from 90. The schedule `mist` ([18](../02-systems/18-threats-monsters-and-raids.md) § Mist nights) fixes it at the warning the evening before, raises the bog bodies on the map besides, and puts no two of the count on one tile.
- `shore`: the black mere's shore ([03](../02-systems/03-terrain-and-mining.md) § The black mere): the dry, outdoor, walkable tiles beside its unfrozen water.

### Trait modifiers

`twilight_pass`: all goblin intervals × 0.5. `serene_vale`: its peril is 0, so only thieves come.

## Party composition

Fractions of `size` by role; the remainder after rounding goes to warriors. A captain is added on top of `size` for raids and sieges, and so are hexers (`gloam_hexer`, [25 Runecraft](../02-systems/25-runecraft.md) § Hexers): at schedule peril 3 from year 3 and at schedule peril 4 from year 2, never at a lower schedule peril or earlier. A bone-caller (`gloam_bonecaller`, § Hexers there) comes on top too, at schedule peril 4 from year 3, or from schedule peril 2 in those years to a hall with ten or more bodies in the open, planned after everyone else. A siege's trollkin follow the schedule peril's row too.

| Kind | Warriors | Archers | Captain | Trollkin | Hexers | Bone-callers |
|---|---|---|---|---|---|---|
| ambush | 60% | 40% | 0 | 0 | 0 | 0 |
| raid | 70% | 30% | 1 | 0 | 1 | 1 |
| siege | 70% | 30% | 1 (+1 per 20 members) | per table | 2 | 1 |
| bandits | 100% (`hillfolk_bandit`) | 0 | 0 | 0 | 0 | 0 |

## What is meant to happen to an old hall

From renown 120 a hall of peril 2 reads the rows of peril 4, and every party is as large as it will ever be: a raid of 24 and its specialists, a siege of 40. That is meant. In a gate passage more goblins hardly tell, and 66 is as many as a map should carry. So past renown 150 (`OLD_HALL_RENOWN`) the schedule does not send more: it sends some raids for something else ([18 § What an old hall is worth](../02-systems/18-threats-monsters-and-raids.md)).

**What the gate costs** such a hall, measured on five saves of play-test 51 (renown 191 to 275, 90 to 105 dwarves, five squads; run 51968692473, a hundred games, in 88 of which the party came):

| Party | Order | Games | Dwarves dead, a game | The worst | Goblins dead, a game | Goods lost |
|---|---|---|---|---|---|---|
| raid, 24 | none (Calm) | 22 | 0.3 | 2 | 15 | none |
| raid, 24 | Hearth alert | 22 | 0.1 | 1 | 13 | none |
| siege, 40 | none (Calm) | 22 | 2.4 | 7 | 33 | none |
| siege, 40 | Hearth alert | 22 | 1.8 | 4 | 35 | none |

The sieges were measured before T-1745, which has a siege stand up to traps; the raid at Calm was measured again after it, and is the same (16 games, 0.3 dead, 15 goblins). A siege is still felt. A raid is not, order or no order, and a raid is what comes most often: that is why the two purposes below are a raid's.

**What the two purposes cost**, on four of the same saves, the same raid of 24:

| Purpose | What the hall does | Games | How it ends | Dwarves dead, a game | Goblins dead, a game |
|---|---|---|---|---|---|
| the road | nothing | 12 | the caravan turned back in 11 | 0 | 0 |
| the road | one squad goes out | 12 | driven off in 12, and thanked | 0.1 | 12 |
| the road | every squad goes out | 12 | driven off in 12, and thanked | 0.1 | 15 |
| the call | the dwarf goes out as he stands | 32 | he won 14, was beaten and spared in 18 | 0.03 | the captain, if he won |
| the call | he is given the weapon he knows, and goes out (two of the halls) | 16 | the captain fell in 16 | 0.1 | the captain |
| the call | refused | 14 | a raid at the gate, beaten | 0.9, the worst 4 | 16 |
| the call | everybody falls on them | 16 | beaten | 0.6, the worst 2 | 17 |

Refusing and falling on them were measured after T-1745 (run 51985512095); the roads and the duels before it (runs 51970153049, 51980970207, 51983750851), and neither is fought among the hall's traps.

- **The road** asks whether the player goes out at all. The price of staying in is that people's trade for a year. Five squads in steel pay little for going, and one squad is enough; what a hall with weak squads pays is not measured. While they are out the gate has nobody.
- **The call** asks for one dwarf. It is the cheapest way out in lives, and brings the least: no iron to gather, and often a legend in a hospital bed. The weapon he holds decides most of it: in two of the halls he had a warhammer he had never learnt, and won none of sixteen; with the sword he knew, the captain fell in all sixteen. Refused, the captain and his hammer come in with the rest, and cost three times what a raid does. A passage of traps can take the captain before he has said a word.
- **How often.** One or two raids come in a year, and about two in three have a purpose (`AIM_PERMILLE`), if a caravan is due or there is somebody to call: one a year, more or less. Ambushes, sieges, thieves and great beasts come as ever.

## Siege breakers

Specialists that open, break or dig through what the fortress hides behind ([18](../02-systems/18-threats-monsters-and-raids.md) § Siege breakers; [design](../../reports/designs/2026-11-28-siege-breakers.html)). Each role is a row, so any one can be turned off alone. A role joins a party of a kind it comes with when the party is warned of (or arrives, for a party with no warning) on or after the first season its peril's column names, and the fortress's renown is at least the row's floor. The column read is the schedule peril (the region's, stepped by renown, [18](../02-systems/18-threats-monsters-and-raids.md) § Schedule peril), as trollkin and hexers read it. `serene_vale` never sees breakers. A role that comes with a raid comes with every raid; one that comes with a late raid comes with a raid only while the schedule brings no sieges, as the late raid that stands in for the siege that has not come.

| Role | Species | Members | Comes with | Peril 0 | Peril 1 | Peril 2 | Peril 3 | Peril 4 | Renown |
|---|---|---|---|---|---|---|---|---|---|
| `ram` | `trollkin` | 2 | siege, late raid | — | year 5 spring | year 4 spring | year 3 spring | year 2 autumn | 10 |
| `picklock` | `gloam_picklock` | 1 | raid, siege | — | year 4 spring | year 3 spring | year 2 autumn | year 2 spring | 10 |
| `sapper` | `gloam_sapper` | 2 | raid, siege | — | year 6 spring | year 5 spring | year 4 spring | year 3 spring | 20 |
| `rockgnaw` | `rockgnaw` | 1 | siege, late raid | — | year 7 spring | year 6 spring | year 5 spring | year 4 spring | 30 |
| `powder` | `gloam_blaster` | 2 | raid, siege | — | year 6 spring | year 5 spring | year 4 spring | year 3 autumn | 25 |
| `ladder` | `gloam_warrior` | 2 | raid, siege | — | year 5 spring | year 4 spring | year 3 spring | year 2 autumn | 10 |
| `engine` | `gloam_catapult` | 1 | siege | — | — | — | year 4 spring | year 3 spring | 30 |

Peril 0 has no column: no raid or siege comes there for a breaker to come with.

When a role can first come is the later of its column's season and the day the first kind of party it comes with is possible (§ Schedule by peril; at a step, the step's day), and the Threats panel's schedule preview names it (18 § Player-facing behavior). At the region's own peril, with renown at the floors, the calendar reads:

| Schedule peril | Raids / sieges | Picklock | Ram | Sapper | Powder crew | Rockgnaw |
|---|---|---|---|---|---|---|
| 4 | autumn Y1 / autumn Y2 | spring Y2 | autumn Y2 | Y3 | autumn Y3 | Y4 |
| 3 | autumn Y1 / Y3 | autumn Y2 | Y3 | Y4 | Y4 | Y5 |
| 2 | spring Y2 / never | Y3 | Y4 (late raid) | Y5 | Y5 | Y6 (late raid) |
| 1 | autumn Y2 / never | Y4 | Y5 (late raid) | Y6 | Y6 | Y7 (late raid) |
| 0 | never / never | — | — | — | — | — |

The ram: two of a siege's trollkin carry it (the siege's trollkin count is unchanged); with a raid, the pair comes on top of its size. The pair take a warrior's kit by tier with no armour and no shield (18 § Siege breakers).

The picklock (T-823): one `gloam_picklock` on top of the party's size, with a raid or a siege, the first breaker a fortress meets (a season before the ram at peril 4, with the same floor). Its floor is the ram's, not the design's 20: at peril 4 the fortresses of the balance sweep stand at renown 5 to 13 at the end of year 1 and 3 to 29 at the end of year 2 (T-822's sweep, run 46229540560), so a floor of 20 would bring the ram first and the picklock only in year 3.

The sapper (T-824): two `gloam_sapper` on top of the party's size, after its picklock, with a raid or a siege: the first digger (18 § Siege breakers). Its floor is twice the picklock's and the ram's, not the design's 40: at peril 4 the sweep's fortresses stand at renown 3 to 27 at the end of year 2 and 2 to 48 at the end of year 3 (T-823's sweep, run 46303524079), so a floor of 40 would bring it to almost none of them in the three years, and 20 brings it in year 3 to a fortress doing as well as most there. It takes the picklock's kit.

The rockgnaw (T-825): one `rockgnaw` and its `gloam_driver` on top of the party's size, after its picklock, with a siege, or with a raid while the schedule brings no sieges (the design's "the year's largest raid where no siege comes"); at most one a year (the first party warned of in a year that brings one), and a party that brings it brings no sappers (one kind of digger to a party). The driver takes the picklock's kit; the beast none. Its floor is half the design's 60, as the sapper's is half its 40: renown is reckoned from portable wealth since T-836, and the six-year probe's fortresses are what a floor must be read against (T-825 § Measurements).

The powder crew (T-826): a `gloam_blaster` and a porter (a `gloam_warrior` of role `porter`) on top of the party's size, last, with a raid or a siege; the porter carries the charge's powder kegs, one with a raid and two (a great charge) with a siege. Both take the picklock's kit, whole, with no roll. A party that brings a rockgnaw brings no powder crew before year 6 (`POWDER_WITH_ROCKGNAW_YEAR`). Its floor is half the design's 50, as the sapper's and the rockgnaw's are half theirs: it comes in the sweep's third year at peril 4 to a fortress doing as well as most there (renown 2 to 48 at the end of year 3).

## Hostile gear by tier

`tier = min(peril, 3)` for warriors and archers; sieges `+1`; captains `+1`, 4 at most; tier 0 exists only for restless dead and bandits. A captain who calls a dwarf out ([18 § What an old hall is worth](../02-systems/18-threats-monsters-and-raids.md)) is of tier 4 anywhere.

| Tier | Metal | Warrior kit | Archer kit | Captain extra | Hexer kit | Dread hexer kit | Picklock kit | Bone-caller kit |
|---|---|---|---|---|---|---|---|---|
| 0 | wood/rusted iron (poor) | club or rusted short sword, cap | — | — | — | — | — | — |
| 1 | copper | short sword or mace (50/50), cap, leather jerkin, buckler 50% | bow, 30 wooden arrows, dagger, cap, jerkin | helm, mail shirt | wand (stone amethyst), dagger, cap, leather jerkin | wand (stone sapphire), dagger, cap, leather jerkin | dagger, cap, leather jerkin | wand (stone bone), dagger, cap, leather jerkin |
| 2 | bronze | short sword, axe or mace, cap, leather jerkin, shield 50%, leggings | bow, 30 bone arrows, dagger, cap, jerkin | helm, mail shirt, shield | wand (stone amethyst), dagger, cap, leather jerkin | wand (stone sapphire), dagger, cap, leather jerkin | dagger, cap, leather jerkin | wand (stone bone), dagger, cap, leather jerkin |
| 3 | iron | axe, mace or spear, helm 50%, mail shirt 50% else jerkin, shield 60%, leggings | bow, 30 iron arrows, short sword, cap, jerkin | helm, mail shirt, greaves, shield | wand (stone amethyst), dagger, cap, leather jerkin | wand (stone sapphire), dagger, cap, leather jerkin | dagger, cap, leather jerkin | wand (stone bone), dagger, cap, leather jerkin |
| 4 | steel | axe, warhammer or spear, helm, mail shirt, shield 70%, greaves, gauntlets 50% | bow, 30 steel arrows, short sword, helm, mail shirt | helm, breastplate, greaves, gauntlets, shield | wand (stone amethyst), dagger, cap, leather jerkin | wand (stone sapphire), dagger, cap, leather jerkin | dagger, cap, leather jerkin | wand (stone bone), dagger, cap, leather jerkin |

Each comma-separated entry of a kit is one roll on 18's stream, at its percentage or 100%. "A, B or C" and "A or B (50/50)" are one entry: one of them, drawn uniformly, so every warrior wields exactly one weapon. "X 50% else Y" takes Y when the roll for X fails. A "jerkin" is a leather jerkin. Arrows are of what their entry names: wooden arrows of the bow's wood, bone arrows of bone, iron and steel arrows of that metal. The export reads every word of a kit as an item and fails on one it cannot name.

Quality: common; captains fine. An artifact in a captain's hands takes the place of its kit's piece ([18](../02-systems/18-threats-monsters-and-raids.md) § Artifacts in captains' hands). A picklock ([18](../02-systems/18-threats-monsters-and-raids.md) § Siege breakers) takes its kit whole, with no roll, as a hexer and a bone-caller do. Restless dead carry a rusted (poor) iron weapon with 30% chance. A bow, a club and a wand are of wood (oak); a cap, a jerkin, leggings, boots and a quiver of leather; the rest of the tier's metal. `(stone amethyst)` sets that stone in the item when it is made, as a runeforge sets a channel's: a hexer's wand is a wand of frost (Frostbind), a dread hexer's a wand of dread (Dread), a bone-caller's a wand of raising (Raise). A hexer whose entity id is a multiple of `DREAD_HEXER_EVERY` (18 § Tuning constants) takes the dread hexer kit, every other hexer the hexer kit. A hexer holds no other stone, and its kit is taken whole, with no roll.

## Cavern monsters

From [creatures.md](creatures.md): initial spawns and caps per cavern; daily respawn chance per species when below cap and the cavern is breached. `fungal_depths` multiplies caps by 1.5, rounded up (a cap of 3 becomes 5). Monsters wake on breach; `blind_stalker` and `giant_cave_spider` ambush from stealth.

| Cavern | Species | Initial | Cap | Daily respawn ‰ |
|---|---|---|---|---|
| 1 | `cave_crawler` | 2 | 3 | 30 |
| 1 | `giant_cave_spider` | 2 | 3 | 30 |
| 2 | `blind_stalker` | 2 | 3 | 30 |
| 2 | `troll` | 1 | 2 | 20 |
| 3 | `magma_wyrm` | 1 with `wyrm_roost`, else 0 | 1 | 0 |
| 3 | `blind_stalker` | 1 | 2 | 20 |
| 3 | `troll` | 1 | 2 | 20 |

The counts are measured (T-1762): since what lives in a cavern can come up, a season with cavern one open costs a hall that has soldiers and no door one or two of them, and a hall that never answers a fifth.

## The Deep

`DEEP_PRESSURE_PER_TILE` = 10 per deepsilver tile mined; thresholds and emergences:

| Level | Pressure | Emergence | Announcement |
|---|---|---|---|
| 1 | 50 | 3 `hollow_crawler` | "The Deep stirs. Something has noticed the pale metal being taken." |
| 2 | 150 | 2 `hollow_stalker` + 3 `hollow_crawler` | "The rock cracks below. The Hollow sends its hunters." |
| 3 | 300 | 1 `magma_wyrm` (if none alive) + 2 `hollow_stalker` | "Fire moves in the deep. A wyrm has come up." |
| 4 | 500 | 1 `hollow_maw` + 4 `hollow_crawler` + 2 `hollow_stalker` | "The Hollow opens its mouth." |

After level 4, a wave every `HOLLOW_WAVE_DAYS` (28) days: wave n brings 3 + n crawlers, 1 + n/2 stalkers, and a maw every third wave; 'The Hollow does not forget.'

A vein of deepsilver has 6 tiles on average (5 with one vein at wealth 2; two veins at wealth 3): mining one whole vein reaches level 1; two veins level 2 to 3; every vein on a wealth-4 map (18 tiles → 180) reaches level 2 and stays there unless the player keeps digging for the wyrm chamber's vein. Level 4 needs deliberate mining of deepsilver from the Sea of Fire's rim over years; it is the endgame.

## Warnings and fog

`WARNING_DAYS` = 1 for raids and sieges; fog halves it. The warning names the edge ("the eastern edge") and the size band: "a few" (< 6), "a band" (6–15), "a horde" (> 15).
