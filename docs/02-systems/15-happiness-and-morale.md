# 15 Happiness & Morale

**Owner:** `systems/morale` · **Depends on:** [10-dwarves.md](10-dwarves.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [`../00-vision/vision.md`](../00-vision/vision.md)

## Purpose

Make dwarves' lives matter without letting misery snowball. A dwarf's mood is one visible number built from listed causes. Mood changes how fast dwarves work and, at the bottom, what small trouble they cause. Fortress-wide mood drives immigration. The system is built so that a fortress whose needs are met cannot reach Miserable.

## Concepts

- **Thought**: a row of `personality-and-thoughts.md`: an id, a diary line, a signed value, a duration, a decay shape, a per-cause cap, a trigger, and personality scaling.
- **Active thought**: an instance on a dwarf with a start tick and a current value.
- **Standing thought**: a thought that persists while its condition holds (a need over its want threshold, no bedroom, an unburied dwarf).
- **Mood**: 0–`MOOD_MAX`, recomputed hourly.
- **Tier**: Ecstatic, Content, Fine, Unhappy, Miserable.
- **Hall spirit**: the average mood of adult dwarves.
- **Sulk**: the act of a dwarf who has been Miserable for `SULK_DAYS`.
- **Like**: a material or a kind of item a dwarf is fond of, one or two per dwarf (§ Likes).

## Rules

### Mood

```
positives    = min(POSITIVE_CAP, Σ value of active thoughts with value > 0)
negatives    = min(NEGATIVE_CAP, Σ |value| of active thoughts with value < 0)
needPressure = floor(min(NEED_PRESSURE_CAP, Σ |value| of the active standing thoughts hungry, thirsty, tired))
floorPressure = floor(min(NEED_PRESSURE_CAP, Σ |value| of those of them past their margin))
hearthBonus  = hearthHallTierIndex × HEARTH_TIER_BONUS          // 0 with no hearth; bare = 0 … royal = 5 × bonus
raw          = MOOD_BASELINE + positives − negatives − needPressure + hearthBonus + personalityBase
mood         = clamp(MOOD_MIN, MOOD_MAX, max(raw, MOOD_NEEDS_MET_FLOOR − floorPressure))
```

With the constants below: baseline 55, positives up to +40, negatives down to −35, need pressure down to −20, hearth up to +10. The standing thoughts of the three survival needs count twice, once as thoughts and once as pressure: that is what makes neglect, and only neglect, able to take a dwarf below 20. `lonely` counts once, as a thought (T-766). Food, drink and beds are the player's to provide; company is the dwarves' own errand, which a dwarf at work does not take (10 § Behavior selection), so a busy first week with nowhere to talk would otherwise make a gregarious dwarf Miserable by its second day with nothing neglected. With every need met, `needPressure` is 0 and mood is at least `MOOD_NEEDS_MET_FLOOR` (20, Unhappy, not Miserable) whatever the thoughts and the personality. This is the design's anti-spiral guarantee, and the tests in `04-implementation/acceptance-tests.md` check it.

The floor gives way only to neglect (T-767). Hunger, thirst or rest is *past its margin* when it is at least `FLOOR_MARGIN_SHARE` (half) of the way from its want threshold to its critical one (10 § Needs): hunger and thirst 67.5, rest 75. Under that it is the ordinary daily cycle, an evening's tiredness or thirst on the way to a drink: its thought counts twice in `raw` as before, but not in `floorPressure`, so a gloomy dwarf whose negatives have reached `NEGATIVE_CAP` stays at 20 through it and is Miserable only once a need goes unserved past its margin. Before T-767 the floor dropped by every point of need pressure, and in the T-763 probe's 40 first fortnights a restless, sensitive dwarf with nothing it may do (`restless` and `bored` −10.4 each) was Miserable by its fourth to seventh day at a pressure of 1 to 4.

Before T-766 `lonely` was need pressure too, and in a busy first week with no hearth hall a gregarious dwarf could be Miserable by its second to fourth day with nothing neglected, three-quarters of it from `lonely` counting twice; counting it once cut that early misery from 111 dwarf-hours to 24 over T-763's 40 probed timelines. The Mood panel's `Helps:` line for `lonely` still names the remedy.

### Tiers and effects

| Tier | Mood | Productivity | Other |
|---|---|---|---|
| Ecstatic | ≥ 85 | 115% | Talks relieve its social need `ECSTATIC_SOCIAL_BONUS` (10) more (10 § Social, comfort, joy); the dwarf hums (flavor line in the panel) |
| Content | 65–84 | 105% | |
| Fine | 40–64 | 100% | |
| Unhappy | 20–39 | 90% | Slower; idles at the hearth sooner: takes 10's hall errand when social, comfort or joy reaches its want threshold, not `LEISURE_MARK` |
| Miserable | < 20 | 80% | Sulk counter runs; idles at the hearth sooner, as Unhappy |

Productivity is read by 11 as the work rate multiplier and by 10 as `productivity(id)` together with 17's wound modifier. The tier bounds and the productivity factors are *unmeasured*.

### Thoughts

Thought triggers are declarative: `{ event: EventType, where?: predicate on fields, target: which field names the dwarf }`. The morale system subscribes to every event named by any thought row and applies matching thoughts. A row of the meal, sleep or weather family that gives a condition and no event takes its family's event (`MealEaten`, `Slept`, `DwarfOutdoorsIn`), and the row is selected by the event's documented fields. Standing thoughts are condition checks, not events. `MealEaten` carries `mealType`, the id of the eaten item's type (easy, fine or lavish meal), and `ItemDestroyed` carries the item's final `quality`, so that the meal rows and `masterwork_lost` can be matched. Complex thoughts (friend died, saw a friend hurt) come from `ThoughtSource`s registered by 10.

Value scaling: `value × personalityMultiplier(dwarf, thought) × stageMultiplier` where `stageMultiplier` handles meal staleness (13) and room tiers (14) through the `where` predicate selecting a specific row per tier.

Decay: `linear` (value falls to 0 over `durationHours`) or `halflife` (value halves every `durationHours / 3`). A `halflife` thought keeps at least 1, or its whole value when that is smaller (a stoic's halved −1), until `durationHours` have passed, so a ±1 row lasts its hours instead of rounding away within the first (T-569); after its hours it is removed once under 1, so a large one (−15 over 336 hours) runs on past them as before. Negative event thoughts use `halflife` with shorter durations than positive ones of similar weight, so bad days fade faster than good ones; the small −1 annoyances (`lab_stink`, `nettles`, `drank_cactus`, `smoky_hall`, `spat_on`) are all `halflife` and hold their −1 for their 12 hours.

Caps: a thought with `cap = 1` refreshes its start tick instead of stacking; `cap = n` allows n instances (for example `saw_masterwork` cap 3). No thought stacks without limit.

The thought list fixed by this design (values and durations in `03-content/personality-and-thoughts.md`):

- **Standing (needs):** `hungry`, `thirsty`, `tired`, `lonely`, `uncomfortable`, `restless`, `bored`; **standing (conditions):** `no_bedroom`, `slept_on_floor_last_night` (0 since T-572: the floor's thought is `slept_on_floor`), `unburied_dead` (any dwarf corpse unburied for 3+ days), `unclothed`, `in_miasma` (while standing in it), `in_pain` (pain above threshold), `bedridden` (a patient that lies in its bed; not one that still lies where it fell), `the_dead_linger` (10 § The lingering: −1 for each lingerer, at most −4, for everyone), `ancestors_near` (§ Grief and burial; positive), `bears_artifact` (16 § Bearing an artifact; positive, for its bearer).
- **Food and drink:** `ate_easy_meal`, `ate_fine_meal`, `ate_lavish_meal`, `ate_raw_food`, `ate_stale_food`, `ate_in_bare_hall`, `ate_in_decent_hall`, `ate_in_fine_hall`, `ate_in_grand_hall`, `ate_in_royal_hall`, `drank_ale`, `drank_fine_drink` (wine, bellwine, mead), `drank_water`, `drank_from_puddle` (surface water outdoors).
- **Sleep:** `slept_in_bare_room` … `slept_in_royal_room`, `slept_in_shared_bed_room` (a bedroom not their own), `slept_on_floor` (−2), `slept_outdoors`, `well_rested`, `slept_on_a_pallet` (`Slept`'s `bedType` a pallet, −1), `slept_in_a_bed` (a wooden bed not dressed, +1), `slept_in_a_soft_bed` and `slept_in_a_featherbed` (`Slept`'s `bedding`, 10 § Sleeping).
- **Social and comfort:** `talked_with_friend`, `talked_with_someone`, `sat_in_fine_room`, `hearth_visit`, `watched_pyre` (`PyreWatched`, 10), `hearth_lit` (one-time, everyone), `thane_hall_grand`, `thane_hall_bare`, `admired_statue`, `saw_masterwork`, `saw_it_carved`, `saw_the_dead_carved` and `saw_myself_carved` (`CarvingSeen`, 03 § Engravings), `felt_mist`, four for each water that falls in a hall (`FallWatched`, 10 § Needs: `ate_`, `sat_`, `stood_` and `stared_` `by_the_sea`, `by_the_river` and `by_dark_water`), four for a hall with a view over a cavern (`ViewWatched`, 10 § Needs: `ate_` and `idled_` `over_the_deep`, and `over_the_grove` when it is in sight), `warm_spring`, `saw_wisp` (a wisp appears within 8 tiles in line of sight, at most once a day: a dwarf who holds it sees no other), `lab_stink` (a dwarf of the fortress steps within `LAB_STINK_TILES` of a laboratory that spoiled a batch today, while it does not hold the thought: 25 § Draughts).
- **Work and skill:** `made_masterwork`, `made_fine_item`, `skill_milestone` (levels 5/10/15/20), `legendary`, `finished_big_job` (`GreatDiggingDone`, 03 § Digging as a job: an order of `GREAT_DIGGING_TILES` tiles or more is done and that many of them were dug: everyone with the mining labor, whoever dug), `harvest_in` (farmers on harvest), `first_vein` (the finder), `rune_sick` (a caster's desperate fourth vial, 25 § Vials).
- **Midwinter (10):** `midwinter_great`, `midwinter_kept` and `midwinter_poor` (`MidwinterFeast`, by how it went: everyone; a great one the winter after a great one, with nothing new on the table, is `midwinter_kept`).
- **The harvest evening (10):** `harvest_evening` (`HarvestEvening` but for a `bare` one: everyone) and `named_at_harvest` (whom it names).
- **Weather:** `caught_in_rain`, `caught_in_storm`, `snowed_on`, `bitter_cold`, `sweltering`, `saw_sunlight` (a dwarf who has been underground for 7+ days sees the sky: positive).
- **Habits and vermin (08):** `cat_left_a_rat` (`VerminKilled` with a `gift`: that dwarf), `rats_in_the_larder` (`MealEaten` while `LARDER_RATS` (6) vermin or more live in the hall), `woken_by_geese` (`SentryCalled` for a stranger: each dwarf asleep within `GEESE_WAKE_RADIUS` (10) of the animal on its level; it is not in fact woken), `kept_awake_by_crickets` (`Slept` within `CRICKET_RADIUS` (3) of a built cage, on its level, whose creature sings in one: 08 § Habits, `tells caged`).
- **Making do:** `drank_cactus` (`DrankFromPlant`), `nettles` (`Stung` with `source: nettle`), `stung` (`Stung` with `source: bees`: a beekeeper or a passer-by, 08 § Hives), `spat_on` (`SpatOn`: the dwarf a camel spat on as it was milked or shorn, 08 § Products), `ate_wyrmtongue` (`MealEaten` whose `seasoned` holds `wyrmtongue`), `ate_salted_meal` (`MealEaten` whose `seasoned` holds `salt`), `smoky_hall` (`SmokyFuelBurned`: every fortress dwarf within `SMOKE_RADIUS` of its `tile`, Chebyshev on its level, 05 § Smoke; one that names a `dwarfId`, a candle's tallow smoke, to that dwarf alone, 14 § Candle stands and lanterns), `ate_by_candlelight` (`MealEaten` with `candlelit`: a meal at a table in comfort light, 10 § Eating and drinking), `feasted` (`MealEaten` with `feast`: a serving of a feast, 10 § Feasts), `held_a_feast` (`ItemCrafted` of `cook_feast`: everyone, 12 § Feasts), `drank_from_a_mug` (`MealEaten` with `mug`: a seat whose table holds its mug, 14 § Mugs at the table), `thane_pleased` (`WhimJudged` met: everyone) and `thane_grumbled` (`WhimJudged` missed: its `thaneId` alone, 10 § The Thane's whim), `smelled_smokehouse` (`ItemCrafted` of `smoke_meat` or `smoke_fish`: every fortress dwarf within `SMOKE_RADIUS` of the smokehouse's centre but its worker; the thought keeps the meat's species as its `detail`, which its text names: "Smells of smoked boar. Hungry now."). `saw_the_star` (`CraterEntered`: the dwarf who steps into a `starfall` crater; its cap and 168 hours keep it from repeating while it lasts, and the first entry of a fortress is a note, 10 § Movement), `forged_the_star` (`ItemCrafted` of a piece whose material is `star_steel`, to the crafter; the bars smelted from the meteorite and bars melted back are not pieces, so the smelter has none; there are three bars, so at most a handful of pieces). **The Thane's whim is all face:** `thane_pleased` and `thane_grumbled` are ordinary thoughts on `WhimJudged`, and nothing else in this system reads a whim: no other thought, no sulk, no mood cascade (flavour report item 26). **Wyrmtongue keeps out the cold:** a dwarf who holds `ate_wyrmtongue` (24 hours) is not given `bitter_cold`, and one it already holds is removed when `ate_wyrmtongue` is added. **Qiviut is warm:** a dwarf who wears anything of `qiviut_cloth` has `warm_in_qiviut` where it would have had `bitter_cold`.
- **Loss and fear:** `dwarf_died`, `friend_died`, `they_raised_my_friend` (§ Grief and burial), `pet_died`, `child_died`, `saw_death`, `masterwork_lost`, `artifact_lost` (an artifact the hall held is gone: its maker and its last bearer), `was_wounded`, `saw_hostile`, `raid_arrived`, `thief_escaped_with_my_things` (owner of a stolen item), `lost_limb`, `saw_great_beast` (`BeastSeen`: a dwarf the first time it sees a beast, once a visit) and `beast_took_mine` (`BeastLeft`: the `owners`, whose own thing or pet it took) (18 § Great beasts).
- **A raid of the hall's own** (27 § Coming home): `saw_another_valley`, `went_for_it`, `left_one_there` and `one_short_on_the_road` for those who went, `counted_them_home`, `one_short_at_the_gate`, `cold_side_of_the_bed`, `empty_chair` and `they_are_late` for those at home.
- **Likes:** `glad_of_relic`, `glad_of_masterwork`, `slept_near_liked` and `ate_at_liked_table` (§ Likes).
- **Pride and relief:** `beast_went_away` (`BeastLeft` by itself or sated, with no dwarf killed), `beast_driven_off` and `beast_slain` (everyone, 18 § Great beasts), `raid_repelled`, `killed_hostile` (soldiers), `caravan_arrived`, `immigrants_arrived`, `buried_friend`, `memorial_placed`, `kept_the_wake`, `sat_with_the_dead`, `friend_is_still` and `night_of_names` (§ Grief and burial), `friend_at_rest` (its friends) and `laid_to_rest` (everyone) when a lingerer goes (10 § The lingering), `got_it_out` (after a sulk), `healed`, `came_of_age` (family; dwarves keep no family links, so no one has it), `new_hearth_hall_tier` (everyone, when the hearth hall reaches a new tier), `deep_stirred_dread` (negative, everyone, when the Deep stirs; short), `eased` (a calming draught, 25 § Draughts; half its value for one within `CALM_REST_DAYS` of the last), `dosed_again` (that early second draught).

An artifact a dwarf bears may keep a thought off it, make one weigh more, or give it a standing one (`thought_block`, `thought_percent`, `bearer_thought`: 25 § Enchantments in combat). `bitten_by_blade` (`ArtifactBit`) and the standing `carrying_gloam_thing` are such.

Personality scaling (three traits per dwarf from the table): `stoic` halves negatives; `sensitive` multiplies both by 1.3; `gregarious` doubles social thoughts and lonely; `solitary` halves social thoughts and lonely; `brave` halves fear thoughts; `timid` doubles them; `patient` halves restless; `restless` doubles it and `bored`; `tidy` doubles `in_miasma`; `messy` halves it; `greedy` doubles `thief_escaped_with_my_things` and `saw_masterwork`; `ascetic` halves room thoughts both ways. `personalityBase` is +3 for `stoic` and `brave`, −3 for `sensitive` and `timid`, 0 otherwise, summed.

### Likes

Each dwarf likes one thing, or two with `LIKES_TWO_PERMILLE` (10), drawn from `likes` (`personality-and-thoughts.md` § Likes) by each row's `freq`, the second among the rows not yet drawn. A like is a material (oak, gold, deepsilver) or an item type (great axes, mugs): a material is liked in an item of any type made of it, an item type in an item of any material. The likes are drawn when the dwarf arrives, with the embark party or with its wave of migrants, on a stream of their own (`10.likes`), so no other draw of the fortress moves; they are kept on `Personality.likes` and never change. A dwarf of a save from before likes has none.

A masterwork, or a named relic (a king's tomb's, 03 § Sealed vaults), *comes into the fortress* once: when it is made there (`MasterworkCreated` of an item) or, for one made elsewhere, when it is first stored (a `haul_to_stockpile` job completed with it in a stockpile, or in a container on one). An artifact comes in when it becomes the hall's (`ArtifactGained`, 13 § Artifacts), whatever its quality, and is named as a relic is. Then every fortress dwarf who likes its type or its material is glad of it: `glad_of_relic` for a relic, which names it ("Grimsong is ours now. Just what I like."), and `glad_of_masterwork` for any other masterwork, which names its material and type ("A masterwork oak table is ours. Just what I like."). A dwarf who likes neither its type nor its material has no thought; one who likes both has one. The item is remembered (`welcomed`), so a masterwork made in the fortress and then stored, or a relic stored, taken out and stored again, gladdens no one twice; an item gone is forgotten at the next `DayPassed`.

A dwarf is also glad of the liked things it lives with. One who sleeps in its own bed in its own bedroom (`Slept` with `ownBed`) is given `slept_near_liked` when the bedroom holds a built piece of furniture of a liked type or material, read as the room's score reads it (14 § Rooms and quality: a building with a footprint tile in the room, by its linked item, or by its own material when it has none), or an item such a piece holds (a mug on a table, a warhammer on a rack); the first piece by id names it ("Slept near my oak cabinet. Just what I like."). One who eats at a table (`MealEaten` with `atTable`; its `seat` is the chair) is given `ate_at_liked_table` when a built table beside the chair (an `eat_at` building 8-adjacent to its footprint on its level) is of a liked type or material, the first by id ("Ate at the oak table. Just what I like."). Both are small comforts in the scale of the room rows, +2 and +1 for a day with a cap of 1, so a dwarf who sleeps and eats among what it likes holds +3 at most, less than one step of its bedroom's tier.

Likes make dwarves glad and nothing else: there are no dislikes, a like is no need, and no rule of work, hauling or equipment reads one but the ideas of the inspired (10 § Inspiration). `glad_of_relic` is announced (§ Registrations); `glad_of_masterwork` is seen only in the thought list.

### Hall spirit

`hallSpirit = mean(mood of adult dwarves)` recomputed hourly. `HallSpiritChanged { value, tier }` when the tier (same bands as mood) changes. 21 reads the value; the status bar colors the hearth glyph by tier.

### Sulks

Each `HourPassed`, the hourly recomputation counts the hour for every dwarf whose tier it leaves Miserable (`miserableHours` on `Mood`). Each `DayPassed`, for each dwarf: a day of `SULK_DAY_HOURS` Miserable hours or more counts, `sulkCounterDays += 1`; a day with no Miserable hour decays it by 1 (not to below 0); a day of fewer hours leaves it as it was. The day's hours then start again from 0. At `SULK_DAYS` the dwarf sulks once, the counter resets to 0, and the dwarf gets `got_it_out`. A day is counted by its hours, not by the mood at the day's turn: a mood that hovers about 20 as the needs rise and fall is Miserable for hours of most days while it lasts, and seldom at one given instant. A fortress that leaves its dwarves without beds, drink or food for a week sees sulks; one that feeds and houses them does not, and the needs-met floor (§ Mood) is unchanged.

The sulk kind depends on personality, first match wins:

| Trait | Sulk | Effect |
|---|---|---|
| `restless` | takes the day off | behavior `idle` for one day; refuses jobs; announcement note |
| `gregarious` | argument | picks the nearest dwarf; both get `argued` (−5, 2 days); a grudge is added (10); announcement note |
| `sensitive` | weeps at the hearth | drops its job, goes to the hearth hall and stays there idle for up to a day, until a job or a need takes it away; gets `wept` (+5 after: relief); announcement note |
| `greedy` | hoards | takes one craft item to their bedroom (13 `owned`): the nearest that lies free in the hall, one out of a stack, never a merchant's, one that a table holds, one that somebody carries or an artifact; no announcement |
| otherwise | breaks a chair | destroys the nearest chair, table or cabinet of common quality or below (never masterworks, never beds); announcement alert, which names the piece and the room it stands in and shows the piece ("Knud Ironhand smashed a chair in Hearth hall #1 in a temper."; with no room, "… smashed a chair in a temper."; with nothing to smash, "… stormed about in a temper, but found nothing to smash."). This system only chooses the furniture: `SulkHappened` carries its building id, and 14 removes it in its own tick |

Sulks never involve violence, never target other dwarves' bodies, never destroy stockpiled goods, and never happen more than once per `SULK_DAYS` per dwarf.

### Grief and burial

`dwarf_died` for everyone (small), `friend_died` for friends (10's close friends: at most `FRIENDS_MAX` and a spouse, so a death hurts a few dwarves hard and the rest of the hall lightly; T-1264), `pet_died` for the owner, `child_died` for everyone (stronger). `unburied_dead` is standing for everyone while any dwarf corpse is unburied for more than 3 days. Willpower resists grief (10 § Attributes): each grief thought (group `loss` and negative: `dwarf_died`, `friend_died`, `pet_died`, `child_died`, `unburied_dead`) is scaled for the dwarf who has it by × (250 − Willpower) / 200, after its personality scaling, so Willpower 50 keeps it, 100 grieves three-quarters as much and 0 a quarter more. `buried_friend` and `memorial_placed` are positive and, on `Buried`, remove `unburied_dead` if it was the last corpse. The death thoughts are triggered by 17's `CreatureDied` when the dead creature's species is a dwarf, and read the event's `faction` and `ageTicks` for their conditions. `saw_death` takes a fortress creature of any species but a summoned one (25 § Summons): a summon's fading or fall is no death to see. `memorial_placed` is given only for a `Buried` with `coffinId: 0` (a memorial slab); a burial in a coffin outside a tomb does not give it.

The tomb counts: `buried_friend` is worth more by the tier the tomb has at the burial (`Buried`'s `tombTier`), its row's list from no tomb to royal. `ancestors_near` stands for every fortress dwarf while some tomb has ancestors in it (14 § Burial, Ancestors), at its row's value for the best such tomb's tier.

A `friend_died` thought keeps its *subject*, the dead dwarf's id. `SatWithTheDead` (10 § Mourning) halves the hours that the visitor's `friend_died` for that dead dwarf has left, rounded down, and gives it `sat_with_the_dead`, which names the dead. `RemainsBuried` gives the one who carried them `buried_a_stranger`, and `RevenantRested` (18 § The revenant) everyone `the_captain_rests`, which names him. A `friend_died` with no subject, from an older save, is the one meant when it is the only one the dwarf holds. A `Sat` at a wake gives `kept_the_wake`, which names the dead the mourner came for, and `NamesRead` gives everyone `night_of_names`.

Who sees a lingerer (10 § The lingering) has `saw_a_lingerer`, or `saw_my_friend_again` when the dead was a friend; 10 gives both, and they name the dead. Its habits give those near it `talked_at_the_dead`, `slept_by_the_dead`, `heard_the_door` and `heard_weeping`.

A friend raised by a bone-caller (`Raised` with a `dwarfId`, 25 § Summons) gives the friends of the dead `they_raised_my_friend`, and its fall (`RisenFell`) `friend_is_still`; both name the dead. A stranger's raising gives no thought. The dwarf who kills a raised dwarf has `put_to_rest`, which names it, in place of `killed_hostile`.

A dwarf whose shot goes astray into another of the hall has `shot_one_of_ours` when it hurts, and `killed_one_of_ours`, which names the dead and lasts three weeks, when the other dies of it, at once or later (16 § Kills and loot, T-1626).

A corpse consumed by a predator is lost for burial. It no longer counts as present unburied remains, but its loss emits no `Buried` event or burial relief; existing death thoughts keep their normal duration.

### Interaction with 10 needs

Need pressure is part of the mood formula, so a hungry fortress is an unhappy fortress before it is a starving one. The standing need thoughts are both the legible form of the pressure ("Hungry (−6)" in the dwarf's thought list) and its measure: all seven count among `negatives`, and `hungry`, `thirsty` and `tired` also make up `needPressure`, lowering the needs-met floor only past their margin (§ Mood). `lonely`, `uncomfortable`, `restless` and `bored` are ordinary standing negatives: a fortress without chairs, a meeting area or time to talk is gloomier, not miserable. A dwarf on duty with a squad (16 § Squads: its squad in `train` or `active`, or any squad under a `watchful` or `hearth` alert) is not `restless`, whatever its purpose: drill and guard are something to do.

Masterwork sight thoughts consume 10's `SawMasterwork` event on room entry. Its visible objects are floor items and installed furniture, excluding container contents and the viewer's own work; 10 saves the per-dwarf seen-item memory.

## State

- `Mood` components: `value, tier, thoughts: { thoughtId, startTick, baseValue, detail?, subject? }[], sulkCounterDays, miserableHours` (the hours Miserable since the last `DayPassed`; omitted while 0).
- `hourPassedDue`: an `HourPassed` whose hour the next recomputation counts (omitted while none).
- `hallSpirit`, `hallSpiritTier`.
- Saved `hourlyDue`: a pending mood/hall-spirit recomputation, including the initial recomputation before the first system tick. Loading restores that pending work; saving neither executes it nor advances the clock. Once the initial recomputation has run, loading does not schedule it again.
- Rng stream (sulk target choice).
- `welcomed`: the masterworks and relics already come into the fortress (§ Likes), ascending; an item gone is dropped at the next `DayPassed`. Saved, omitted when empty.
- `labStinks`: the laboratories that spoiled a batch today, each its footprint's bounds and the tick the day ends; an `ItemCrafted` of the spoiled draught (its draught row's trigger is `never`) adds its workshop. Expired marks are dropped at the next move. Saved, omitted when empty.

## Interfaces

### Reader

- `morale.mood(id)`, `morale.tier(id)`, `morale.productivity(id)` (percent)
- `morale.thoughts(id)` (id, text, current value, remaining hours)
- `morale.hallSpirit()`, `morale.hallSpiritTier()`
- `morale.mourned(id)` — the dead whose `friend_died` the dwarf still holds, oldest first; 0 for one with no subject (10 § Mourning)
- `morale.def(thoughtId)`
- `morale.dayOff(id)` — the dwarf is taking the day off after a `restless` sulk

### Commands

None.

### Events consumed

`HourPassed` (recompute), `DayPassed` (sulks, standing conditions), every event referenced by a thought row (declared from the table at init), `RoomQualityChanged`, `HearthLit`, `Buried`, `CorpseCreated`, `ItemCrafted` (a spoiled batch marks its laboratory for `lab_stink`), `EntitiesMoved` (`saw_sunlight`, `admired_statue`, `lab_stink`), `MasterworkCreated` and `JobCompleted` (a masterwork or relic comes into the fortress, § Likes), `Slept` and `MealEaten` (liked furniture in the dwarf's own bedroom, a liked table, § Likes).

### Events emitted

`MoodTierChanged { id, from, to }`, `ThoughtGained { id, thoughtId, value, detail? }` (only for thoughts with `announce: true`, such as `made_masterwork`; `detail` the word its text names, a relic's name), `SulkHappened { id, kind }`, `HallSpiritChanged { value, tier }`.

### Registrations

Panel `mood`; inspector section `creature › mood` (mood, tier, thoughts sorted by absolute value with remaining time, personality with its effects in words); status bar hearth glyph; announcements: `SulkHappened` (note or alert per kind), `MoodTierChanged` to Miserable (note). The miserable line gives the dwarf's reasons, its `LOG_MISERABLE_REASONS` (24) strongest negative thoughts at that moment, in their own words: 'Ketil Ironvein is miserable: "I am hungry. Slept on the floor. My friend is dead."'. The tier is the mood's band at each hourly recomputation, so a mood that hovers about 20 as hunger, thirst and rest rise and fall can fall to Miserable several times a day; the announcer, not the simulation, keeps that from filling the log. A day's miserable lines are one line, as the starving line is (24 § Announcements and the log): it names each dwarf once as it first falls that day, by first name, with the reasons that weigh most over the dwarves named (each reason's values summed over them, the first given first on a tie): '3 dwarves are miserable: Ketil, Asa, Njal. "I am hungry. I am thirsty. Slept on the floor."'. A dwarf already named on the day's line makes no line when it falls again that day; the line keeps its place, takes the time of the latest dwarf named and focuses the first; the next day starts a new line. So a dwarf is told at most once a day, and a fortress's misery is one line a day however many dwarves share it.

The unburied dead: on each `DayPassed`, while some dwarf's body (a corpse or a skeleton with a dwarf's name, not memorialized) lies unburied and the free coffins are too few for the bodies that can be reached, from the first morning after the death, or has lain so past `UNBURIED_DAYS`, the condition of the `unburied_dead` thought, whatever the coffins, an alert counts every unburied dwarf body, of any age, and says what holds the burials back; its focus and subject are the oldest body. A body no living dwarf can walk to (its tile's walker label is none of the living dwarves'; with no dwarf alive, none is out of reach) takes no coffin, so the free coffins (14's `buildings.freeCoffins()`) are set against the bodies that can be reached. The first of these that applies is the line. Under the `hearth` alert nobody carries a body or builds a coffin: "4 dead wait for burial. Nobody goes to them under the Hearth alert: they are buried after it, [m] [1]." (`announce.unburied.hearth`). When some body is out of reach and the free coffins are enough for the rest, it names the oldest body out of reach and where it lies, and is its focus and subject: "1 dead dwarf waits for burial: Ingrid Shaletongue lies where no one can reach (54,49,z17)." (`announce.unburied.unreachable`; more than one: "Ingrid Shaletongue and 2 more lie …", `announce.unburied.who_more`); once a memorial slab can name the dwarf (14's `buildings.memorialEligible`: it has lain there `UNBURIED_DAYS`, or only its bones are left), it adds "…; a memorial slab [b > Furniture] can stand in for a grave." (`announce.unburied.unreachable_slab`), and then comes again only after seven days, or at once when its words change (T-1672). A body out of reach is never counted lost on its own: its `unburied_dead` lasts until the body is buried or a slab names the dwarf. A free coffin that no living dwarf can come to stand beside takes no body and is not counted free. When those and the coffins that can be reached are enough together, the way is what is missing: "3 dead wait for burial and 3 coffins stand empty where no one can reach, the first at (78,60,z32): something shuts the way in." (`announce.unburied.shut`, its focus and subject the first such coffin; when it is another coffin that stands before it, the line names that one: "… the first at (78,60,z32): the coffin at (77,60,z32) stands in the way.", `announce.unburied.shut_coffin`; either comes again only after seven days, or at once when its words change); when they are not, the line below says what is missing besides them, and "1 coffin stands empty where no one can reach, at (78,60,z32)." (`announce.unburied.shut_too`) follows it. Short of free coffins while every tomb is full (14 § Burial, Coffins ready: no tomb can take another coffin): "5 dead wait for burial: Tomb #1 is full. Zone another tomb [z], or place a coffin yourself [b]." (`announce.unburied.tomb_full`, naming the one tomb; with more, "… every tomb is full. …", `announce.unburied.tombs_full`): the standing order sets no coffin where it would bar the way in, but one that the player places on a free tile takes a burial like any other. With coffins enough while a body waits for the beast that killed the dwarf to go (11 § Blocking and retry, *Where one of us fell*): "1 dead dwarf waits for burial: the boar is still about where Unn Hollowroot lies, and nobody goes there." (`announce.unburied.awaited`), again only after seven days. Otherwise it says how many coffins are missing and the next step it needs: build coffins while some are in stock (available coffin items with no occupant, 13's `countAvailable`), order them while none are. With no free coffin: "5 dead wait for burial and no coffin is free: build coffins [b > Furniture], best in a tomb [z]." (`announce.unburied`), or with none in stock "5 dead wait for burial and no coffin is free or in stock: [o] order coffins, or set Tomb #1's coffins ready [z]." (`announce.unburied.order`, naming the first tomb; with no tomb "… [o] order coffins, and zone a tomb [z] to keep them ready.", `announce.unburied.order_no_tomb`); with fewer free coffins than bodies: "5 dead wait for burial and only 2 coffins are free: build 3 more [b > Furniture]." (`announce.unburied.few`), or with none in stock "5 dead wait for burial, only 2 coffins are free and none in stock: [o] order 3 more." (`announce.unburied.few_order`); with enough, when something else holds the burials back (no hauler, a forbidden body): "5 dead wait for burial: 5 coffins are free." (`announce.unburied.free`). When the coffins placed and not built yet (`planned` or `constructing`) make up for those missing, nothing is left for the player to do: it is told only past `UNBURIED_DAYS`, "4 dead wait for burial: 4 coffins are placed and not built yet." (`announce.unburied.placed`), even with every tomb full of them, and does not stand in Jobs under *Waits for you*. When none is in stock and the orders still have enough of them to make: "4 dead wait for burial: 4 coffins are on order. Build [b > Furniture] sets each in a tomb when it is made." (`announce.unburied.ordered`). The missing count is the bodies that can be reached less the free coffins. A coffin outside a tomb also takes a burial (14, the `coffin` row), so the line asks for coffins first. It is a standing alert (24 § Announcements and the log): one line while it lasts.

A quarrel names both ("Ulrik Runeborn has picked a quarrel with Vera Forgestair.", from `SulkHappened`'s `partnerId`), and their thought of it ("Had an argument.") has then no line of its own. `ThoughtGained` (note) is the dwarf's thought in its own words: 'Ketil Ironvein: "I made a masterwork."'. A thought that one event gives to many dwarves at once (`raid_repelled` and `hearth_lit` to everyone, `argued` to both of an argument's pair) is one line: the `ThoughtGained` events of one thought in one tick make one line, which names two dwarves ('Ketil Ironvein and Orm Ashbrow: "Had an argument."') and counts more ('13 dwarves: "We drove them off."') (24 § Announcements and the log). A thought whose text names a word says it: the relic's line names the relic ('3 dwarves: "The old king's Grimsong is ours now. Just what I like."').

## Player-facing behavior

- Mood panel: a summary of the thoughts held by most dwarves, with their weights and how many hold each, which lists a thought's holders on demand; then every dwarf with its tier and its three strongest current thoughts; sortable; click to inspect.
- Status bar: the hearth glyph colored by hall spirit tier; hovering shows "Hall spirit: Content (71)".
- The thought list in a dwarf's inspection is the whole explanation of the number.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `POSITIVE_CAP` | 40 | |
| `NEGATIVE_CAP` | 35 | |
| `NEED_PRESSURE_CAP` | 20 | |
| `MOOD_NEEDS_MET_FLOOR` | 20 | Mood floor while no need is neglected |
| `FLOOR_MARGIN_SHARE` | 0.5 | Share of the way from a need's want threshold to its critical one before its thought lowers the floor (T-767; hunger, thirst, rest) |
| `HEARTH_TIER_BONUS` | 2 | Per hearth hall tier index (bare 0 … royal 5) |
| `SULK_DAYS` | 7 | Counted days before a sulk (*unmeasured*) |
| `SULK_DAY_HOURS` | 6 | Miserable hours that make a day count toward a sulk (*unmeasured*) |
| `UNBURIED_DAYS` | 3 | *unmeasured* |
| `LAB_STINK_TILES` | 3 | A dwarf this close to a laboratory that spoiled a batch today (the larger axis distance to its footprint, on its level) gets `lab_stink` (*unmeasured*) |

Thought values, durations and decay shapes are content; `MOOD_BASELINE` is global. The weight of need pressure is the standing need thoughts' rows (`personality-and-thoughts.md` § Standing needs: "−(hunger − 50) / 5, min −10"), which the game reads: each row's threshold, the points over it per −1, and its cap.

## Extension points

- More uses of likes (§ Likes): dislikes, or a like that steers a crafter's choice of material.
- More feasts of the year, as the midwinter one and the harvest evening (10): each needs its own reason to be let go.
- Stress that accumulates across seasons: a second slow variable feeding `personalityBase`; keep the caps.
