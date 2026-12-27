# The unmeasured numbers

**2026-12-27, branch t-unmeasured.** What is wanted was written and committed before the first figure (3ad735f43).

**How:** `measure.yml` run 52086467663, one probe that writes everything down at once (`test/perf/t1771_unmeasured.test.ts`, `unmeasured_watch.ts`): 28 bot halls of five years (six seeds each at peril 0 to 3, four at peril 4), 18 saved halls of the play-tests played on twice, 188 hall-years in all; and 420 fights with raiders shut in. A second run, 52094846704, looked at the new numbers. "Saves" are the halls of the play-tests, "bots" those of the script.

## The table

| | What | Wanted | Measured | Done |
|---|---|---|---|---|
| 1 | Going in after raiders shut in (T-1771), 12 soldiers on 20 raiders | day 1 like the open fight; half on day 4; hardly anybody on day 6 | 9.2 dead on day 1, 5.5 on day 4, 4.9 on day 6. Six soldiers on ten: 3.3, 1.9, 1.8 | **`SHUT_IN_NUMB` 40 to 80, no upper end**: 9.2, 4.3, 2.5. Six on ten: 3.3, 1.4, 1.1 |
| 2 | The infected | nine in ten live, cleaned within a day; half die with nobody to clean | Cleaned within a day: 3 of 3 lived, but the rule gives 4 rolls of 5%, so 19% die. **Never cleaned: 33 of 33 died** (3 more were open at the end, 4 died of other things) | **`INFECTION_CURE_DAYS` 3 to 2** and no roll on the first midnight: 10% die, reckoned. **New: `INFECTION_BEATEN_DAYS` 14**: half die uncleaned, reckoned. Counted in eight halls: 2 of 2 cleaned lived, and **4 of 14 uncleaned** where it was none; fewer than reckoned, and too few to say more |
| 3 | Guests a year, from Year 2 | 1 to 2 at peril 0 and 1; 0.5 to 1.5 at 2 and 3 | bots 0.96, 1.04, 1.17, 0.96 at peril 0 to 3; saves 1.6, 1.1, 1.3, 1.5 | Kept. By kind below |
| 4 | Ideas | the first in Year 3 or 4, then 1 to 2 a year | bots: 16 of 28 halls had one, the first on day 255 to 427; 0.7, 0.6, 0.4, 0.3 a year at peril 0 to 3. **Saves: 3 in 52 hall-years, only in halls that had a master already** | Kept. T-NEW: the idea needs a master no played hall has |
| 5 | Visits from an open cavern, a year | 2 to 8; never half the hall | saves 2.4, 4.2, 3.8 at peril 0 to 2 (no save at 3), 3.4 at 4. Dead a year 0.6, 3.5, 2.3 and 3 | Kept |
| 6 | The traveller | one in five years | 24 of 28 bot halls, nine of them two; mostly in the winter of Year 2 | Kept |
| 7 | Words on ore | 3 to 12 a year | **27 to 30 in Year 1**, 15 to 17 in its first 28 days; 8 to 13 in Year 2 | **`ORE_SIGN_REST` half a day to 6 days, `_OTHER` 3 to 12**: 12 to 16 and 3 to 7. Iron still on day 3; copper on day 16 to 29, before on 4 or 5 |
| 8 | Wrecked outside by those shut out | about once a year at peril 2 and up; felt, not ruin | 0.3, 0.6, 0.5, 0.9 a year at peril 1 to 4, none at 0. Mostly one building and 10 to 30 tiles of crop; at worst nine buildings, or 128 tiles | Kept |
| 9 | The restless dead | at most one dead in two autumns | 3 dead in eight autumns of saves. In the arena 1.4 a site in the first autumn, 0.8 with all called in ([the fights](2026-12-23-unquiet-dead-fights.md)) | Kept |
| 10 | Waves of newcomers a year | 2 or 3, none given up | bots 1.9, 2.4, 2.5, 2.8 at peril 0 to 3. Of 33 waves that waited 28 came, half of them within two days, the last after 8; five had not come by the end | Kept |
| + | Those robbed abroad | | not counted again: 0 for a sensible raider, 1.8 in four years for a greedy one ([raids over the years](2026-12-26-raids-over-years.md)) | Kept. The robbed beast is still unmeasured |

### Shut in, all of it

Dead of the soldiers, 20 fights to a cell; iron arms and armor, level 5. "Day 6" is behind a wall: behind a door they rush out on day 5.

| | day 1 | day 2.5 | day 4 | day 6 |
|---|---|---|---|---|
| 20 raiders, 12 soldiers, before | 9.2 | 9.6 | 5.5 | 4.9 |
| the same, now | 9.2 | 9.1 | 4.3 | 2.5 |
| 20 raiders, 6 soldiers, before | 5.0 | 4.9 | 4.9 | 4.8 |
| the same, now | 5.0 | 4.9 | 5.2 | 3.9 |
| 10 raiders, 6 soldiers, before | 3.3 | 3.4 | 1.9 | 1.8 |
| the same, now | 3.3 | 3.4 | 1.4 | 1.1 |
| 10 raiders, 12 soldiers, before | 1.4 | 1.3 | 0.8 | 0.8 |
| the same, now | 1.4 | 1.3 | 0.6 | 0.5 |

Day 0 is the same as day 1 (9.2). Six on twenty kill 3 on day 1, and 9 or 10 on day 4 or 6 where they killed 6. **Nobody dies if nobody goes in**: they rush the door on day 5 and go home without the loot, 20 times of 20. The number makes the game easier for one who waits, and changes nothing about a siege that is not shut in.

### Guests by kind and peril

| Peril | bots: kin, thane, mother, maker | saves: kin, thane, mother, maker |
|---|---|---|
| 0 | 0, 21, 0, 2 | 12, 10, 0, 0 |
| 1 | 12, 9, 0, 3 | 10, 2, 1, 0 |
| 2 | 12, 8, 7, 1 | 14, 1, 3, 0 |
| 3 | 14, 7, 0, 2 | 8, 5, 0, 0 |
| 4 | 8, 3, 0, 0 | 2, 0, 0, 0 |

- In a young hall at peril 0 nobody has died, so no kin can come, and **the thane is nearly the only guest**.
- **The maker came in no saved hall.** He wants a masterwork worth 250 or more. About seven of the 23 saves I looked at have one, all of them big; there he can come.
- I changed nothing here, because the harvest's agent works on guests at this hour.

## What surprised me

1. **Every infection that was not cleaned killed.** The rule that brightleaf treats infection was a rule that nothing else does. Now a strong half gets over it.
2. **A hall can have the medic, the herb and no bucket.** One saved hall had five brightleaf and no bucket, and its infected died one after another, while the log promised that the medic would clean the wound. The line now says that there is no bucket and where to order one.
3. **One spider hung a hall with webs, and half the hall stood still for good.** In a saved hall of 69 a medic took nine tenths of a day for twenty tiles, and his patient died. A giant cave spider had come up on day 591 and spun its webs where it stood, on the way through the hall. A web stays until it is gathered, and holds whoever steps on it for 100 ticks, each time. For the thirty days after it **30 of the 62 dwarves were held at any time**. The spec says that a spider webs its lair; the code webbed the place where the spider was. Mended: 3 of 66, at one web by a lair on the way. A web in the hall of an older save stays until a Gather zone takes it. A player whose dwarves are slow gets no line about it.
4. **Nobody in a played hall masters a craft.** The best maker of the hall of 105 dwarves, in its ninth year, had level 5 to 7. Its fighters have 20. So no ideas, and few masterworks.
5. **Waiting for the shut-in raiders stopped paying on day 4**, because their weakness had an upper end that day 5 reached.
6. **More bleed to death than fall.** Of 620 dead of the bot halls 395 bled out, 211 were killed outright and 14 died of an infection. Not looked into.

## What was mended beside the numbers

- The webs (surprise 3) and the line about the bucket (surprise 2).
- The scale of the ore words stands in ticks in the table, so that the test that pins the table reads it.

## What never happened

In no hall of the first run: 118 kinds of event. Nearly all of them wait for something that neither the script nor my player does, so that says nothing about them: no sortie left, no cavern, vault or barrow was opened on purpose, nothing was blasted, no rune, no pyre, no deepsilver. The play-tests have seen most of those. What is left:

- **The white hart** needs a shining grove, and only two halls lit one. Not a fault that I can show.
- **A guest or a traveller who dies in the hall** never came about, in 177 guests and 37 travellers. The rules are tested; it is rare, and may be.
- **The revenant** rose in neither of the two saves with an old battlefield, which had no word of him at all. Likely they are older than he is; I did not check it.

## Where the bots are worthless

- **Ideas and masterworks:** the script has one crafter who makes goods by the hundred. Read the saves.
- **What comes out of a cavern:** the script opens none. In it only giant spiders got out. Read the saves.
- **Infections:** 2 of 18 were cleaned within a day. In every one of the uncleaned cases of the second run the hall had buckets and no brightleaf: the script does not gather it. So this says what an uncleaned infection does and not how often a player's is cleaned.
- **The saves are worthless for how long a hall lives:** nobody gives orders in them, and most starve in the second year. They are counted while they live. One bot hall stopped in Year 3 by a fault of its script.

## Not measured

- The robbed beast (`ROBBED_BEAST_DAYS`), and all of sorties.
- How many of the infected live under the new numbers, well enough: 16 cases are few, and most of the figure is reckoned from the rule.
- Ore words under the new numbers after Year 1 (at 3 and 6 days: 12 to 29 in Year 1, 5 to 14 in Year 2, 3 to 8 in Year 3, then next to none), and guests of the harvest and the feast, whose numbers are being changed now.
- Why so many bleed to death. How many halls have had webs in them: of the 18 saves I looked closely at one.
- Everything else in the list below: about 1,000 lines still say *unmeasured*.

## What would be right, written before measuring

| | What | Rows | The spec's words | Right would be |
|---|---|---|---|---|
| 1 | Raiders shut in, and going in after them | `SHUT_IN_*` | "a player who drops a gate behind raiders has done something clever, and has to see something come of it" | Going in on day 1 costs about what the open fight costs. On day 4 half of that, on day 6 hardly anybody. Waiting is always cheaper, going in is never mad with twelve in iron |
| 2 | An infected dwarf | `INFECTION_CURE_DAYS`, the roll at midnight | "brightleaf treats infection" | Cleaned within a day: nine in ten live. With nobody to clean it: about half die |
| 3 | Guests, by kind | `GUEST_REST_DAYS`, `GUEST_QUIET_DAYS`, `GUEST_WEIGHTS`, `MAKER_PIECE_WORTH`, `THANE_*` | "one or two a year; one in a valley that is never quiet sees few or none" | From year 2: 1 to 2 a year at peril 0 and 1, 0.5 to 1.5 at 2 and 3. Every kind that can come has come once in five years; none is more than half of all |
| 4 | Inspiration | `INSPIRE_*` | "Once in a while a master has an idea" | The first in year 3 or 4; then 1 to 2 a year, at any peril |
| 5 | What comes up from an open cavern | `CAVE_WAY_TICKS`, `CAVE_BALK_TICKS`, `CAVE_RETURN_TICKS` and the later comers | "they come up by ones and twos" | 2 to 8 visits a year with a way in, at peril 0 as elsewhere; never half the hall in a year |
| 6 | The traveller snowed in | `TRAVELLER_PERMILLE` | "one winter in three at the most" | One in the first five years in nearly every hall with snow |
| 7 | Words on ore | `ORE_SIGN_EVERY_LEVEL`, `ORE_SIGN_REST*` | "a miner who cuts rock reads it" | The first in Year 1; 3 to 12 a year while the hall digs; never two a day for a week |
| 8 | What a raid shut out wrecks | `WRECK_SHARE_PERCENT` | "wrecks a share of what stands outside" | Felt and not ruin: a raid leaves two thirds, a siege a third; a hall behind doors meets it about once a year at peril 2 and up |
| 9 | The restless dead | `RESTLESS_PER_NIGHT` | "harm nobody who stays away" | One dwarf in reach on some nights of an autumn; at most one dead in two autumns |
| 10 | Newcomers | `IMMIGRATION_PERMILLE`, `WAVE_WAIT_DAYS` | "per eligible season" | Two or three waves a year, none given up for want of days |
| + | Those robbed abroad come for their own | `GRAVE_DAYS`, `ROBBED_BEAST_DAYS` | | Known: 0 a hall in four years for a sensible raider, 1.8 for a greedy one. The robbed beast: at least once for a hall that robs lairs |

## The list

1,020 lines in `docs/02-systems` and `docs/03-content` say *unmeasured*. By what the player feels when the number is wrong, the ones that matter first:

| Where | Lines | Rows by name (the first of each) | If it is wrong the player feels |
|---|---|---|---|
| **Said to happen, and may never** | | | |
| 28 guests | 11 | `GUEST_REST_DAYS`, `GUEST_WEIGHTS`, `MAKER_*`, `KIN_STAY_PERMILLE`, `MOTHER_LULL_DAYS`, `THANE_*` | nobody ever knocks, or it is always the same one |
| 10 dwarves, the ideas, the dead, wishes | 25 | `INSPIRE_*`, `LINGER*`, `HABIT_*`, `EMBERS_*`, `FEAST_*`, `PYRE_*`, `WISH_*` | a story the game has and never tells |
| 21 newcomers and the traveller | 20 | `IMMIGRATION_PERMILLE`, `WAVE_WAIT_DAYS`, `TRAVELLER_*`, `ROOM_WORD`, `FAMILY_PERMILLE` | a hall that never grows, or grows before it can be fed |
| 03 words on ore, vaults, barrows, meres, boneyards | 45 | `ORE_SIGN_*`, `FAR_SHORE_REST_DAYS`, `VAULT_*`, `BARROW*`, `MERE_*`, `GROVE_*` | a mountain with nothing in it, or a log full of ore |
| **How deadly** | | | |
| 18 raiders, their morale, the shut in, the wrecking | 60 | `SHUT_IN_*`, `WRECK_*`, `MORALE_*`, `RETREAT_*`, `LADDER*`, `ENGINE_*` | a clever trick that is worth nothing; a yard not worth building |
| 18 what comes up, who rises, who comes for their own | 25 | `CAVE_*`, `RESTLESS_PER_NIGHT`, `GRAVE_DAYS`, `ROBBED_BEAST_DAYS`, `DEEP_*`, `REVENANT_*` | an open cavern that is safe, or that ends the hall |
| 17 wounds | 19 | `INFECTION_CURE_DAYS`, `UNTREATED_FRACTURE_PERCENT`, `HOSPITAL_*`, `DRESSING_*` | dwarves lost to a scratch, or a hospital nobody needs |
| 16 fighting, 19 traps | 52 | `PERCEPTION_RADIUS`, `FLEE_*`, `CHARGE_*`, `COMRADE_*`, `TRAP_*` | fights that make no sense |
| 08 beasts, herds, birds, bees | 94 | `NOISE_*`, `HERD_*`, `SWOOP_*`, `HIVE_*`, `BREED_*`, `TRAIN_*` | a wild that stands still, or a pasture that empties by itself |
| **How the days go** | | | |
| 20 caravans | 46 | `CARAVAN_*`, `REQUEST_*`, `MARGIN_*`, `REP_*` | nothing worth buying, or nothing worth making |
| 05 to 07, 09, 12 to 15: fire, weather, farms, hunting, rot, rooms, thoughts | 142 | `FIRE_SPREAD_PERMILLE`, `WILT_PERMILLE`, `FISH_*`, `ROT_*`, `CANDLE_*`, `SULK_DAYS` | stores that rot or never do, a fire that is nothing or everything |
| 03 content tables: prices, creatures, beasts, habits | 45 | the notes under the tables | one good thing to make and forty idle ones |
| 01, 02: worlds and embarks | 38 | `TRAIT_MAX_PER_REGION`, `RUIN_*`, `EMBARK_*` | every site alike |
| **Hardly seen in play** | | | |
| 03 (the rest), 04, 10 (the rest), 11, 22, 25: searches, retries, budgets | 135 | `PATH_*`, `*_NODE_LIMIT`, `*_RETRY_TICKS`, `FLUID_*` | a dwarf who dawdles; checked by the tests and the frame times |
| 23, 24, 26: colours, rows, sounds | 259 | `ISO_*`, `GUI_*`, `MUSIC_*`, `AMBIENCE_*` | a matter of eyes and ears, looked at in the stills, not counted |
