# Personality and Thoughts

**Owner:** content (`personality`, `thoughts`) · **Depends on:** [`../02-systems/15-happiness-and-morale.md`](../02-systems/15-happiness-and-morale.md), [`../02-systems/10-dwarves.md`](../02-systems/10-dwarves.md)

## Personality traits

Each dwarf has three traits, one from each of three randomly chosen pairs (never both of a pair). `freq` is the relative weight within its pair; `base` is added to the mood baseline; `groups` lists the thought groups the trait scales and by how much.

| id | name | pair | freq | base | groups scaled | description shown |
|---|---|---|---|---|---|---|
| `stoic` | Stoic | temperament | 50 | +3 | negatives ×0.5 | "Takes hardship in stride." |
| `sensitive` | Sensitive | temperament | 50 | −3 | positives ×1.3, negatives ×1.3 | "Feels everything keenly." |
| `gregarious` | Gregarious | sociability | 50 | 0 | social ×2, `lonely` ×2 | "Loves company." |
| `solitary` | Solitary | sociability | 50 | 0 | social ×0.5, `lonely` ×0.5 | "Prefers their own company." |
| `brave` | Brave | courage | 50 | +3 | fear ×0.5 | "Does not scare easily." |
| `timid` | Timid | courage | 50 | −3 | fear ×2 | "Startles at shadows." |
| `patient` | Patient | pace | 50 | 0 | `restless`, `bored` ×0.5 | "Content to wait." |
| `restless` | Restless | pace | 50 | 0 | `restless`, `bored` ×2 | "Needs to be doing something." |
| `tidy` | Tidy | order | 50 | 0 | `in_miasma` ×2, `admired_statue` ×1.5 | "Cannot stand a mess." |
| `messy` | Messy | order | 50 | 0 | `in_miasma` ×0.5 | "Does not notice a mess." |
| `greedy` | Greedy | wealth | 50 | 0 | `thief_escaped_with_my_things` ×2, `saw_masterwork` ×2, `hoards` sulk | "Likes owning fine things." |
| `ascetic` | Ascetic | wealth | 50 | 0 | room thoughts ×0.5 both ways | "Needs little." |

Sulk kinds by trait are in 15.

## Likes

What a dwarf may like: a material, or a kind of item ([15](../02-systems/15-happiness-and-morale.md) § Likes). Each dwarf likes one or two of these, drawn when it arrives; `freq` is the relative weight of the draw. A material row is liked in an item of any type made of it; an item row in an item of that type, of any material. The look panel names them by the material's name or the item type's plural ("Likes oak and great axes"). A dwarf is glad of a liked masterwork or relic coming into the fortress, of liked furniture in its own bedroom and of a liked table it eats at (`glad_of_relic`, `glad_of_masterwork`, `slept_near_liked` and `ate_at_liked_table`, below).

| id | kind | freq |
|---|---|---|
| `oak` | material | 1 |
| `yew` | material | 1 |
| `birch` | material | 1 |
| `gold` | material | 1 |
| `silver` | material | 1 |
| `copper` | material | 1 |
| `iron` | material | 1 |
| `steel` | material | 1 |
| `deepsilver` | material | 1 |
| `granite` | material | 1 |
| `marble` | material | 1 |
| `obsidian` | material | 1 |
| `great_axe` | item | 1 |
| `axe` | item | 1 |
| `warhammer` | item | 1 |
| `maul` | item | 1 |
| `short_sword` | item | 1 |
| `pike` | item | 1 |
| `crossbow` | item | 1 |
| `crown` | item | 1 |
| `mug` | item | 1 |
| `figurine` | item | 1 |
| `ring` | item | 1 |
| `statue` | item | 1 |

## Thoughts

Columns: `value` signed; `hours` duration; `decay` `linear` or `halflife` or `standing` (persists while the condition holds; value may scale with the condition); `cap` instances; `group` for personality scaling (`social`, `fear`, `room`, `need`, `loss`, `pride`, `craft`, `weather`, `comfort`, `none`); `trigger` the event with a predicate; `announce` whether the log mentions it. `text` is the diary line.

### Standing needs (group `need`)

| id | text | value | trigger |
|---|---|---|---|
| `hungry` | "I am hungry." | −(hunger − 50) / 5, min −10 | hunger ≥ 50 |
| `thirsty` | "I am thirsty." | −(thirst − 50) / 5, min −10 | thirst ≥ 50 |
| `tired` | "I am tired." | −(rest − 60) / 5, min −8 | rest ≥ 60 |
| `lonely` | "I have not talked to anyone in a while." | −(social − 50) / 10, min −5 | social ≥ 50 |
| `uncomfortable` | "I have not sat down in comfort for days." | −(comfort − 55) / 10, min −4 | comfort ≥ 55 |
| `restless` | "I have nothing to do." | −(purpose − 60) / 10, min −4 | purpose ≥ 60, not on duty with a squad |
| `bored` | "Nothing lifts my spirits." | −(joy − 60) / 10, min −4 | joy ≥ 60 |

### Standing conditions

| id | text | value | group | trigger |
|---|---|---|---|---|
| `no_bedroom` | "I have no room of my own." | −2 | room | no assigned bedroom (checked daily; after the first 14 days) |
| `unburied_dead` | "The dead lie unburied." | −4 | loss | any dwarf corpse unburied > `UNBURIED_DAYS` |
| `the_dead_linger` | "Someone has not left." | −1 for each lingerer, min −4 | loss | `dwarves.lingerers()` is not empty (everyone) |
| `carrying_gloam_thing` | "Carrying a goblin thing." | −2 | none | bears an artifact with the quirk Goblin-forged ([artifacts.md](artifacts.md)) |
| `unclothed` | "I have no proper clothes." | −3 | comfort | missing any clothing slot |
| `in_miasma` | "The stench is unbearable." | −5 | comfort | standing in miasma |
| `in_pain` | "It hurts." | −(pain / 10), min −8 | none | pain ≥ 20 |
| `bedridden` | "I cannot leave my bed." | −6 | none | bedridden |
| `slept_on_floor_last_night` | "Slept on the floor last night." | 0 | room | (no thought: `slept_on_floor` carries the floor, T-572) |
| `ancestors_near` | "The old ones are close by." | +1 / +2 / +3 by tomb tier fine, grand, royal | pride | some tomb has ancestors in it (14's `buildings.ancestorTier()`), by the best such tomb's tier (everyone) |
| `bears_artifact` | "{artifact} is mine to carry." | +2 | pride | bears an artifact by order (16 § Bearing an artifact), one with no `bearer_thought` of its own; `{artifact}` is its name |

### Food and drink

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `ate_easy_meal` | "Had a decent meal." | +2 | 24 | linear | 1 | comfort | `MealEaten` easy |
| `ate_fine_meal` | "Had a fine meal." | +5 | 36 | linear | 1 | comfort | `MealEaten` fine |
| `ate_lavish_meal` | "Had a lavish meal." | +10 | 48 | linear | 1 | comfort | `MealEaten` lavish |
| `ate_raw_food` | "Ate something raw." | −1 | 12 | linear | 1 | comfort | `MealEaten` raw |
| `ate_stale_food` | "The food was stale." | −2 | 12 | halflife | 1 | comfort | `MealEaten` stale stage |
| `ate_in_bare_hall` | "Ate in a bare hall." | 0 | — | — | — | room | (no thought) |
| `ate_in_decent_hall` | "Ate in a decent hall." | +2 | 24 | linear | 1 | room | `MealEaten` at table, tier decent |
| `ate_in_fine_hall` | "Ate in a fine hall." | +4 | 24 | linear | 1 | room | tier fine |
| `ate_in_grand_hall` | "Ate in a grand hall." | +7 | 36 | linear | 1 | room | tier grand |
| `ate_in_royal_hall` | "Ate in a royal hall." | +10 | 48 | linear | 1 | room | tier royal |
| `drank_ale` | "Had a drink." | +3 | 24 | linear | 1 | comfort | `DrankAlcohol` ale, beer |
| `drank_fine_drink` | "Had a fine drink." | +5 | 36 | linear | 1 | comfort | `DrankAlcohol` wine, bellwine, mead |
| `drank_strong_drink` | "Sang at the hearth. Everyone heard." | +5 | 24 | linear | 1 | comfort | `DrankAlcohol` spirits |
| `drank_aged_drink` | "That was a good year." | +2 | 24 | linear | 1 | comfort | `DrankAlcohol` aged |
| `drank_vintage_drink` | "A vintage. They do not make them like that." | +4 | 36 | linear | 1 | comfort | `DrankAlcohol` vintage |
| `drank_water` | "Drank water. Water." | −2 | 12 | halflife | 1 | comfort | `DrankWater` from a well or indoor source |
| `drank_from_puddle` | "Drank from a puddle." | −4 | 12 | halflife | 1 | comfort | `DrankWater` outdoors |
| `drank_cactus` | "Drank cactus. Cactus." | −1 | 12 | halflife | 1 | comfort | `DrankFromPlant` |
| `ate_wyrmtongue` | "Ate something that fought back." | +2 | 24 | linear | 1 | comfort | `MealEaten` seasoned with wyrmtongue; while held, no `bitter_cold` |
| `ate_salted_meal` | "The food was well salted." | +1 | 24 | linear | 1 | comfort | `MealEaten` seasoned with salt |
| `ate_by_candlelight` | "Ate by candlelight." | +1 | 24 | linear | 1 | room | `MealEaten` candlelit |
| `feasted` | "Ate at a feast." | +8 | 48 | linear | 1 | comfort | `MealEaten` feast |
| `drank_from_a_mug` | "Drank from a proper mug." | +1 | 24 | linear | 1 | room | `MealEaten` at a seat with its mug |

### Sleep

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `slept_in_bare_room` | "Slept in a bare room." | 0 | — | — | — | room | (no thought) |
| `slept_in_modest_room` | "Slept in my modest room." | +1 | 24 | linear | 1 | room | `Slept` own bedroom, modest |
| `slept_in_decent_room` | "Slept in my decent room." | +3 | 24 | linear | 1 | room | decent |
| `slept_in_fine_room` | "Slept in my fine room." | +5 | 36 | linear | 1 | room | fine |
| `slept_in_grand_room` | "Slept in my grand room." | +8 | 48 | linear | 1 | room | grand |
| `slept_in_royal_room` | "Slept in my royal room." | +10 | 48 | linear | 1 | room | royal |
| `slept_in_shared_bed_room` | "Slept in someone else's bed." | −1 | 12 | linear | 1 | room | `Slept` unassigned bed |
| `slept_on_floor` | "Slept on the floor." | −2 | 24 | linear | 1 | room | `Slept` onFloor |
| `slept_outdoors` | "Slept under the sky." | −5 | 24 | linear | 1 | weather | `Slept` outdoor tile |
| `well_rested` | "Feel well rested." | +2 | 12 | linear | 1 | comfort | `Slept` with rest reaching 0 |
| `slept_on_a_pallet` | "Slept on a pallet." | −1 | 24 | linear | 1 | room | `Slept` on a pallet (`bedType` `pallet` or `straw_pallet`) |
| `slept_in_a_bed` | "Slept in a proper bed." | +1 | 24 | linear | 1 | comfort | `Slept` in a wooden bed not made up (`bedType` `bed`, bedding `none`) |
| `slept_in_a_soft_bed` | "Slept in a soft bed." | +3 | 24 | linear | 1 | comfort | `Slept` bedding `soft` |
| `slept_in_a_featherbed` | "Slept in a featherbed." | +5 | 36 | linear | 1 | comfort | `Slept` bedding `feather` |

### Social and comfort

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `talked_with_friend` | "Talked with a friend." | +5 | 24 | linear | 2 | social | `Talked` with a friend |
| `talked_with_someone` | "Had a chat." | +3 | 24 | linear | 2 | social | `Talked` |
| `talked_at_the_dead` | "Talked to {name} a while. A good listener." | +1 | 24 | linear | 1 | social | `HabitDone` `keeps_company`, the dwarf that sat (10 source); `{name}` is the dead |
| `sat_in_fine_room` | "Sat in a fine room." | +3 | 12 | linear | 1 | room | `Sat` tier ≥ fine |
| `hearth_visit` | "Warmed myself at the hearth." | +3 | 12 | linear | 1 | comfort | `HearthVisited` |
| `hearth_lit` | "The hearth is lit. This is home now." | +12 | 168 | linear | 1 | none | `HearthLit` (everyone) |
| `new_hearth_hall_tier` | "The hall has never looked better." | +6 | 72 | linear | 1 | room | `RoomQualityChanged` hearth hall, tier up |
| `thane_hall_grand` | "The Thane's hall is a credit to us." | +2 | standing | standing | 1 | room | Thane bedroom tier ≥ grand |
| `thane_hall_bare` | "The Thane sleeps in a hovel." | −1 | standing | standing | 1 | room | Thane bedroom tier ≤ modest |
| `admired_statue` | "Admired a fine statue." | +3 | 24 | linear | 2 | comfort | passing a statue of fine quality or better, once per statue per season |
| `saw_masterwork` | "Saw a masterwork." | +4 | 48 | linear | 3 | craft | `SawMasterwork` |
| `felt_mist` | "Felt the mist of a waterfall." | +5 | 24 | linear | 1 | comfort | `DwarfFeltMist` |
| `ate_by_the_sea` | "The sea came down the wall while I ate. I salted nothing." | +5 | 24 | linear | 1 | comfort | `FallWatched`: sea water, at a meal |
| `sat_by_the_sea` | "Sat down beside the sea. Indoors. Nobody at home will believe it." | +5 | 24 | linear | 1 | comfort | `FallWatched`: sea water, on a seat |
| `stood_by_the_sea` | "Somebody let the sea in on purpose. It was worth it." | +5 | 24 | linear | 1 | comfort | `FallWatched`: sea water, idle |
| `stared_by_the_sea` | "The sea is in the hall. I went back and looked again." | +5 | 24 | linear | 1 | comfort | `FallWatched`: sea water, idle, every other one |
| `ate_by_the_river` | "The river came in at supper and talked the whole time." | +5 | 24 | linear | 1 | comfort | `FallWatched`: river water, at a meal |
| `sat_by_the_river` | "Sat by the falling water until I forgot what I was cross about." | +5 | 24 | linear | 1 | comfort | `FallWatched`: river water, on a seat |
| `stood_by_the_river` | "There is a river in the hall. Somebody meant that." | +5 | 24 | linear | 1 | comfort | `FallWatched`: river water, idle |
| `stared_by_the_river` | "Nobody told me the river was coming. I have put my boots up." | +5 | 24 | linear | 1 | comfort | `FallWatched`: river water, idle, every other one |
| `ate_by_dark_water` | "Ate beside water that never saw the sun. It was good company." | +5 | 24 | linear | 1 | comfort | `FallWatched`: cavern water, at a meal |
| `sat_by_dark_water` | "Sat by the dark water falling. It has come a long way down, and so have I." | +5 | 24 | linear | 1 | comfort | `FallWatched`: cavern water, on a seat |
| `stood_by_dark_water` | "The deep water comes down through our hall now. It sounds pleased." | +5 | 24 | linear | 1 | comfort | `FallWatched`: cavern water, idle |
| `stared_by_dark_water` | "Something in the dark water looked at me on its way past." | +5 | 24 | linear | 1 | comfort | `FallWatched`: cavern water, idle, every other one |
| `ate_over_the_deep` | "Ate my supper with a whole country under the edge of the table. Dropped a crust and never heard it land." | +3 | 48 | linear | 1 | comfort | `ViewWatched`: at a meal |
| `idled_over_the_deep` | "They left the wall off, and on purpose. I looked down until my ale was warm." | +3 | 48 | linear | 1 | comfort | `ViewWatched`: idle |
| `ate_over_the_grove` | "I ate my supper over the shining wood." | +6 | 96 | linear | 1 | comfort | `ViewWatched`: at a meal, the grove in sight |
| `idled_over_the_grove` | "The trees shine under our hall. Nobody had to light them, and nobody had better fell them." | +6 | 96 | linear | 1 | comfort | `ViewWatched`: idle, the grove in sight |
| `warm_spring` | "Warmed my feet in a spring." | +3 | 24 | linear | 1 | comfort | `DwarfNearSpring` |
| `watched_pyre` | "Watched the pyre burn. It was warm, and smelled better than it should have." | +3 | 48 | linear | 1 | comfort | `PyreWatched` the dwarf |
| `warded` | "Felt the ward settle on me." | +1 | 12 | linear | 1 | comfort | `Warded` |
| `saw_wisp` | "Saw a light that was not a lamp." | +2 | 24 | linear | 1 | comfort | `WispAppeared` within 8 tiles and line of sight, once a day (everyone) |
| `lab_stink` | "The laboratory stinks." | −1 | 12 | halflife | 1 | comfort | passing within 3 tiles of a laboratory that spoiled a batch today |
| `nettles` | "Nettles. Of course." | −1 | 12 | halflife | 1 | comfort | `Stung` by a nettle |
| `stung` | "Stung. The bees were not consulted." | −2 | 12 | halflife | 1 | comfort | `Stung` by bees |
| `spat_on` | "The camel spat on me." | −1 | 12 | halflife | 1 | comfort | `SpatOn` |
| `smoky_hall` | "The hall is full of smoke." | −1 | 12 | halflife | 1 | comfort | `SmokyFuelBurned` within `SMOKE_RADIUS` of the workshop, or the dwarf it names (tallow smoke) |
| `smelled_smokehouse` | "Smells of smoked {meat}. Hungry now." | +1 | 12 | linear | 1 | comfort | `ItemCrafted` of `smoke_meat` or `smoke_fish` within `SMOKE_RADIUS` of the smokehouse, not its worker; `{meat}` is the meat's species |
| `held_a_feast` | "We held a feast." | +3 | 72 | linear | 1 | social | `ItemCrafted` of a feast (everyone) |
| `thane_pleased` | "The Thane got what the Thane wanted." | +3 | 72 | linear | 1 | social | `WhimJudged` met (everyone) |
| `midwinter_great` | "A midwinter feast to remember." | +6 | 504 | linear | 1 | social | `MidwinterFeast` great, and not `again` (everyone) |
| `midwinter_kept` | "We kept midwinter together." | +3 | 168 | linear | 1 | social | `MidwinterFeast` fair, or great and `again` (everyone) |
| `midwinter_poor` | "A midwinter feast, and not enough of it." | −4 | 120 | linear | 1 | comfort | `MidwinterFeast` poor (everyone) |
| `harvest_evening` | "Sat by the harvest fire, and stayed too long." | +3 | 192 | linear | 1 | social | `HarvestEvening` of any grade but `bare` (everyone) |
| `named_at_harvest` | "They said my name at the harvest. Twice." | +5 | 672 | linear | 1 | pride | `HarvestEvening` that names this dwarf |
| `traveller_tale` | "A tale from the road, and a true one." | +4 | 336 | linear | 1 | social | (no thought: of a save with a visitor) |
| `traveller_same_tale` | "The tale of the goose again." | −1 | 72 | linear | 1 | comfort | (no thought: of a save with a visitor) |
| `traveller_died` | "The guest by our hearth is dead." | −3 | 96 | linear | 1 | social | (no thought: of a save with a visitor) |
| `guest_at_the_grave` | "They came all that way to sit by one of ours." | +3 | 168 | linear | 1 | social | (no thought: of a save with a visitor) |
| `guest_took_the_dead` | "They had to come and fetch their own dead." | −3 | 168 | linear | 1 | grief | (no thought: of a save with a visitor) |
| `guest_robbed_us` | "We gave them supper, and they took it with them." | −3 | 120 | linear | 1 | social | (no thought: of a save with a visitor) |
| `guest_feast_great` | "The neighbors found nothing to say." | +5 | 336 | linear | 1 | pride | (no thought: of a save with a visitor) |
| `guest_feast_poor` | "The neighbors were very polite about it." | −3 | 168 | linear | 1 | pride | (no thought: of a save with a visitor) |
| `guest_fought` | "They put down the cup and stood with us." | +5 | 336 | linear | 1 | social | (no thought: of a save with a visitor) |
| `guest_died` | "They came as a guest, and died here." | −3 | 96 | linear | 1 | social | (no thought: of a save with a visitor) |
| `goblin_said_thanks` | "She said thank you. That made it worse." | −1 | 72 | linear | 1 | none | (no thought: of a save with a visitor) |
| `thane_grumbled` | "Nobody listens to the Thane." | −1 | 72 | linear | 1 | none | `WhimJudged` missed (the Thane) |

### Work and skill

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `made_masterwork` | "I made a masterwork." | +15 | 168 | linear | 1 | craft | `MasterworkCreated` crafter |
| `made_fine_item` | "Made something fine." | +3 | 24 | linear | 1 | craft | `ItemCrafted` quality ≥ superior |
| `worked_out_craft` | "I worked out something new for the hall." | +5 | 72 | linear | 1 | pride | `StudyCompleted` the dwarf of its last trial (12 § Studies) |
| `skill_milestone` | "Getting better at my craft." | +4 | 48 | linear | 1 | pride | `SkillLevelUp` levels 5, 10, 15, 20 |
| `legendary` | "I have mastered my craft." | +12 | 336 | linear | 1 | pride | `LegendaryReached` |
| `finished_big_job` | "We finished a great digging." | +3 | 48 | linear | 1 | pride | `GreatDiggingDone` everyone with the mining labor (03 § Digging as a job) |
| `harvest_in` | "The harvest is in." | +3 | 48 | linear | 1 | pride | `CropHarvested` (the farmer, once per day) |
| `first_vein` | "I struck ore." | +5 | 72 | linear | 1 | pride | `VeinFound` finder |
| `first_fossil` | "I found the bones of something old." | +3 | 72 | linear | 1 | pride | `FossilFound` finder |
| `attuned` | "Felt the rune answer." | +2 | 12 | linear | 1 | pride | `AttuneSession` with no mishap |
| `singed` | "Singed my beard in the sanctum." | −3 | 24 | halflife | 1 | none | `Mishap` `singed` |
| `rune_sick` | "Too much rune. My teeth hum." | −4 | 24 | halflife | 1 | none | `VialDrunk` a fourth vial in a day |
| `forged_the_star` | "I forged the steel the sky made." | +6 | 168 | linear | 1 | craft | `ItemCrafted` of a piece of `star_steel` (not a bar), the crafter |
| `set_a_fire` | "Set a fire. On purpose, this time." | +1 | 12 | linear | 1 | none | `TileIgnited` the dwarf |
| `bitten_by_blade` | "It bit me." | −1 | 24 | halflife | 1 | none | `ArtifactBit` the dwarf |

### Weather

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `caught_in_rain` | "Got soaked." | −2 | 12 | halflife | 1 | weather | `DwarfOutdoorsIn` rain |
| `caught_in_storm` | "Caught in a storm." | −4 | 12 | halflife | 1 | weather | storm |
| `snowed_on` | "Snow down my collar." | −2 | 12 | halflife | 1 | weather | snow |
| `bitter_cold` | "It is bitterly cold." | −4 | 12 | halflife | 1 | weather | cold_snap |
| `sweltering` | "It is sweltering." | −3 | 12 | halflife | 1 | weather | heatwave |
| `saw_sunlight` | "Saw the sky again." | +3 | 24 | linear | 1 | comfort | first outdoor tile after 7+ days underground |

### Loss and fear

The dwarf, friend and child loss rows match `CreatureDied` of a dwarf only. Friendship comes from 10; the child row uses the recorded age when the dead entity is gone.

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `dwarf_died` | "One of us died." | −5 | 168 | halflife | 3 | loss | `CreatureDied` of a fortress dwarf (everyone) |
| `friend_died` | "My friend is dead." | −15 | 336 | halflife | 2 | loss | `CreatureDied` friend (10 source) |
| `they_raised_my_friend` | "They got {name} up again. That was not {name}." | −4 | 48 | halflife | 1 | loss | `Raised` a dead dwarf, friends of the dead |
| `pet_died` | "My pet died." | −10 | 168 | halflife | 1 | loss | `CreatureDied` pet owner |
| `child_died` | "A child died." | −10 | 336 | halflife | 1 | loss | `CreatureDied` of a fortress child (everyone) |
| `saw_death` | "Watched someone die." | −4 | 72 | halflife | 2 | fear | `CreatureDied` within 8 tiles and line of sight, fortress creature |
| `shot_one_of_ours` | "I shot one of ours." | −4 | 72 | halflife | 2 | loss | `AttackResolved` a missile gone astray that hurt a dwarf of the hall, the shooter |
| `killed_one_of_ours` | "It was my shot that killed {name}." | −12 | 504 | halflife | 2 | loss | `KillRecorded` with `mistake`, a dwarf, the shooter |
| `masterwork_lost` | "My masterwork is gone." | −8 | 168 | halflife | 1 | craft | `ItemDestroyed` masterwork, crafter |
| `artifact_lost` | "{artifact} is gone." | −6 | 168 | halflife | 1 | none | `ArtifactLost` its maker and its last bearer; `{artifact}` is its name |
| `was_wounded` | "I was hurt." | −4 | 72 | halflife | 1 | fear | `WoundInflicted` serious or worse |
| `saw_hostile` | "Saw an enemy." | −3 | 24 | halflife | 1 | fear | `ThreatNearby` |
| `raid_arrived` | "Raiders are at the gate." | −4 | 48 | halflife | 1 | fear | `RaidArrived` (everyone; not for a lone thief's party) |
| `thief_escaped_with_my_things` | "A thief took my things." | −5 | 72 | halflife | 1 | none | `ThiefEscaped` item owner |
| `lost_limb` | "I lost a limb." | −12 | 336 | halflife | 1 | none | `LimbLost` |
| `deep_stirred_dread` | "Something below has noticed us." | −4 | 48 | halflife | 1 | fear | `DeepStirred` (everyone) |
| `summon_turned` | "Something came through that was not called." | −4 | 48 | halflife | 1 | fear | `SummonTurned` (everyone) |
| `put_to_flight` | "Fear took my legs, and I ran." | −2 | 12 | halflife | 1 | fear | `PutToFlight` |
| `heard_a_blast` | "Heard a great blast. The whole hall shook." | −1 | 12 | halflife | 1 | fear | `Blasted` farther than `BLAST_NEAR_RADIUS` (everyone) |
| `blast_beside_me` | "A blast went off right beside me. My ears are still ringing." | −4 | 24 | halflife | 1 | fear | `Blasted` within `BLAST_NEAR_RADIUS` |
| `opened_a_grave` | "Dug into a grave. It was somebody's." | −2 | 48 | linear | 1 | fear | `BarrowOpened`, the dwarf who opened it (`byId`) |
| `argued` | "Had an argument." | −5 | 48 | halflife | 1 | social | sulk argument, both |
| `saw_a_lingerer` | "Saw {name} last night. {name} is dead." | −2 | 24 | halflife | 1 | fear | `LingererSeen` the dwarf, no friend of the dead (10 source); `{name}` is the dead |
| `slept_by_the_dead` | "Slept in {name}'s old room. {name} was there first." | −2 | 24 | halflife | 1 | room | `HabitDone` `keeps_its_room`, the sleeper (10 source); `{name}` is the dead |
| `heard_the_door` | "A door rattled. Nobody was at it." | −1 | 12 | halflife | 1 | fear | `HabitDone` `rattles_a_door`, who is awake near the door (10 source) |
| `heard_weeping` | "Heard weeping. There was nobody." | −1 | 12 | halflife | 1 | fear | `HabitDone` `weeps`, who is awake near it (10 source) |
| `saw_my_friend_again` | "Saw {name} last night, at the old place. Said nothing." | +1 | 24 | linear | 1 | loss | `LingererSeen` the dwarf, a friend of the dead (10 source); `{name}` is the dead |

### Pride and relief

| id | text | value | hours | decay | cap | group | trigger |
|---|---|---|---|---|---|---|---|
| `raid_repelled` | "We drove them off." | +8 | 96 | linear | 1 | pride | `RaidEnded` repelled or wiped (everyone) |
| `killed_hostile` | "I struck down an enemy." | +4 | 72 | linear | 3 | pride | `KillRecorded` killer, hostile victim but no raised dwarf |
| `caravan_arrived` | "Traders have come." | +2 | 48 | linear | 1 | none | `CaravanArrived` (everyone) |
| `immigrants_arrived` | "New faces in the hall." | +3 | 48 | linear | 1 | social | `ImmigrantsArrived` (everyone) |
| `buried_friend` | "Laid a friend to rest." | +8 / +8 / +8 / +9 / +10 / +11 / +12 by `tombTier` none, bare, modest, decent, fine, grand, royal | 96 | linear | 1 | loss | `Buried` friend of the dead |
| `memorial_placed` | "A memorial was placed." | +4 | 96 | linear | 1 | loss | `Buried` with `tombTier: none`, friends |
| `put_to_rest` | "I put {name} to rest. Somebody had to." | +2 | 48 | linear | 1 | loss | `KillRecorded` of a raised dwarf, killer (in place of `killed_hostile`) |
| `saw_the_dead_carved` | "Stopped at {name}, in the stone." | +1 | 48 | linear | 1 | loss | `CarvingSeen` of one of the hall's dead, the dwarf passing ([03](../02-systems/03-terrain-and-mining.md) § Engravings) |
| `friend_is_still` | "{name} is still again." | +2 | 48 | linear | 1 | loss | `RisenFell` a dead dwarf, friends of the dead |
| `kept_the_wake` | "Kept the wake for {name}." | +4 | 96 | linear | 1 | loss | `Sat` with `wake`, the name of the dead the wake is kept for |
| `sat_with_the_dead` | "Sat with {name} a while. Did most of the talking." | +2 | 48 | linear | 1 | loss | `SatWithTheDead` the dwarf |
| `night_of_names` | "Heard the names read." | +3 | 48 | linear | 1 | pride | `NamesRead` (everyone) |
| `friend_at_rest` | "{name} can rest now." | +6 | 96 | linear | 1 | loss | `LaidToRest` friend of the dead (10 source); `{name}` is the dead |
| `laid_to_rest` | "The hall is quieter. Good." | +2 | 72 | linear | 1 | pride | `LaidToRest` (everyone) |
| `got_it_out` | "Feel better after that." | +10 | 72 | linear | 1 | none | `SulkHappened` the dwarf |
| `wept` | "Had a good cry." | +5 | 48 | linear | 1 | none | sulk weep |
| `healed` | "Back on my feet." | +5 (+2 per hospital tier above bare) | 96 | linear | 1 | none | `PatientHealed` |
| `came_of_age` | "The child has grown." | +3 | 72 | linear | 1 | social | `DwarfBecameAdult` family |
| `hoarded` | "Got something nice for my room." | +3 | 48 | linear | 1 | none | sulk hoard |
| `first_runecaster` | "We have a runecaster in the hall." | +4 | 72 | linear | 1 | pride | `FirstRunecaster` (everyone) |
| `the_mere_is_quiet` | "The mere has its dead back, in better beds." | +3 | 96 | linear | 1 | pride | `MereQuiet` with one or more of its dead buried (everyone) |
| `mended_by_rune` | "The rune closed my wound." | +3 | 48 | linear | 1 | none | `Mended` |
| `eased` | "The draught quieted me." | +8 | 72 | linear | 1 | none | `DraughtDrunk` of a calming draught; half, +4, for one within 7 days of the last |
| `dosed_again` | "Another draught. I am tired of draughts." | −4 | 72 | halflife | 1 | none | `DraughtDrunk` of a calming draught within 7 days of the last |
| `walked_with_the_fire` | "Walked behind the fire to the new hearth. Nobody dropped it." | +8 | 120 | linear | 1 | pride | `Sat` with `embers`, by the new hearth ([14](../02-systems/14-buildings-and-rooms.md) § Carry the hearth) |
| `the_fire_came_too` | "The fire has moved, and home went with it." | +5 | 120 | linear | 1 | none | `HearthMoved` (everyone) |
| `saw_the_grove` | "Stood where the trees shine. Did not want to be the first to leave." | +6 | 96 | linear | 1 | pride | `GroveSeen` the dwarf |
| `grove_went_dark` | "There were trees down there that shone. We made chairs of them." | −3 | 96 | halflife | 1 | none | `GroveDark`, every dwarf who has seen the grove, when its last tree was felled |
| `grove_was_lost` | "There were trees down there that shone. Nobody even got a chair out of the last of them." | −3 | 96 | halflife | 1 | none | `GroveDark`, every dwarf who has seen the grove, when a blast took its last tree |
| `saw_the_hart` | "A white hart looked at me, in the dark. I stood as still as I could." | +6 | 96 | linear | 1 | pride | `HartSeen` the dwarf |
| `hart_is_dead` | "There was a white hart down there. There was only the one." | −4 | 96 | halflife | 1 | none | `HartDied`, every dwarf who has seen it |
| `saw_it_carved` | "Passed a carving of it. I was there. It was louder." | +2 | 36 | linear | 1 | pride | `CarvingSeen` of a moment the dwarf lived through ([03](../02-systems/03-terrain-and-mining.md) § Engravings) |
| `saw_myself_carved` | "They have carved me. The nose is wrong." | +3 | 72 | linear | 1 | pride | `CarvingSeen` of the dwarf itself |
| `saw_the_star` | "Stood where the star fell." | +3 | 168 | linear | 1 | pride | `CraterEntered` the dwarf |
| `lit_the_fuse` | "Lit the fuse and walked away. Did not look back." | +3 | 48 | linear | 1 | pride | `Blasted` of a packed charge or a burst rune, its miner |
| `stood_in_the_ribs` | "Stood inside the ribs of something enormous." | +2 | 72 | linear | 1 | pride | `RibsEntered` the dwarf |
| `glad_of_relic` | "{relic} is ours now. Just what I like." | +6 | 168 | linear | 1 | pride | a named relic of a liked kind or material first stored in the fortress, or an artifact of one that becomes the hall's (`ArtifactGained`) (every dwarf who likes it); `{relic}` is its name |
| `glad_of_masterwork` | "A masterwork {item} is ours. Just what I like." | +3 | 72 | linear | 2 | craft | a masterwork of a liked kind or material made in the fortress or first stored in it (every dwarf who likes it); `{item}` is its material and type |
| `slept_near_liked` | "Slept near my {item}. Just what I like." | +2 | 24 | linear | 1 | room | slept in its own bed in its own bedroom, which holds a piece of furniture of a liked kind or material, or an item a piece holds; `{item}` is its material and type |
| `ate_at_liked_table` | "Ate at the {item}. Just what I like." | +1 | 24 | linear | 1 | room | ate at a seat beside a table of a liked kind or material; `{item}` is its material and type |
| `buried_a_stranger` | "Buried a stranger. Somebody should." | +2 | 72 | linear | 1 | pride | `RemainsBuried` the dwarf |
| `the_captain_rests` | "{name} did not rise this year. We buried him." | +3 | 96 | linear | 1 | pride | `RevenantRested` (everyone); `{name}` is the revenant's |
| `made_artifact` | "I made {artifact}. I will not make better." | +20 | 336 | linear | 1 | craft | `ArtifactMade` the maker; `{artifact}` is its name |
| `inspiration_faded` | "I had an idea. It has gone." | −3 | 168 | halflife | 1 | craft | `InspirationLapsed` unanswered or unmade, the dwarf |
| `told_no` | "They said no to my idea." | −2 | 72 | halflife | 1 | craft | `InspirationAnswered` no, the dwarf |
| `saw_likeness` | "Stopped before the statue of {name}." | +4 | 24 | linear | 2 | comfort | passing an artifact statue made in the likeness of one of the hall's dead, in place of `admired_statue` and as often; `{name}` is the dead's |
| `dined_like_a_king` | "Ate at {artifact}. A king could not sit better." | +3 | 24 | linear | 1 | room | ate on a chair or at a table that is an artifact with a `user_thought` of this row; `{artifact}` is its name |
| `stared_at` | "{artifact} watched me all the way past." | −2 | 24 | linear | 1 | fear | passing a statue with a `user_thought` of this row, as often as it is admired; `{artifact}` is its name |
| `saw_great_beast` | "Saw the {beast}. It was not interested in me." | −3 | 48 | halflife | 1 | fear | `BeastSeen` the dwarf; `{beast}` is its name, here and below |
| `beast_went_away` | "The {beast} has gone. We are all still here." | +3 | 96 | linear | 1 | pride | `BeastLeft` left or sated, no dwarf killed by it (everyone) |
| `beast_driven_off` | "We sent the {beast} away." | +6 | 96 | linear | 1 | pride | `BeastLeft` driven_off (everyone) |
| `beast_slain` | "We killed the {beast}. There will be a feast." | +10 | 168 | linear | 1 | pride | `BeastLeft` slain (everyone) |
| `beast_took_mine` | "The {beast} took what was mine." | −4 | 72 | halflife | 1 | none | `BeastLeft` the owners of what it took |
| `grudge_struck` | "The grudge book is a line shorter." | +4 | 168 | linear | 2 | pride | `GrudgeStruck` a line struck, not sold (everyone) |
| `got_mine_back` | "They went and got what was mine." | +6 | 336 | linear | 1 | pride | `GrudgeStruck` the owners of what came home |
| `went_for_my_work` | "They went all that way for something I made." | +5 | 336 | linear | 1 | craft | `GrudgeStruck` the makers of what came home, where another owned it or nobody did |
| `grudge_avenged` | "That was for {name}." | +8 | 336 | linear | 1 | pride | `GrudgeStruck` the friends of its dead; `{name}` is their names |
| `cat_left_a_rat` | "Found a rat in the bed. The cat meant well." | +1 | 24 | linear | 1 | comfort | `VerminKilled` with a `gift`: the owner of the cat, whose bed it is |
| `rats_in_the_larder` | "There are rats in the larder." | −2 | 24 | halflife | 1 | comfort | `MealEaten` while `LARDER_RATS` vermin or more live in the hall (08 § Vermin) |
| `woken_by_geese` | "The geese woke me. It was the caravan." | −1 | 12 | halflife | 1 | comfort | `SentryCalled` for a stranger: each dwarf asleep within `GEESE_WAKE_RADIUS` of the animal |
| `saw_another_valley` | "Saw another valley. Ours is better." | +4 | 336 | linear | 1 | comfort | `SortieReturned`: each of the party or the scouts who came home, when none of them died |
| `went_for_it` | "We went for {item}. We have it." | +5 | 336 | linear | 1 | pride | `SortieReturned` with a good that the order named first: each who came home; `{item}` is the good, one thing with its article ("a short sword") |
| `left_one_there` | "We left {name} there." | −6 | 336 | halflife | 1 | loss | `SortieReturned` with one whose body was not brought, or whom a people kept: each who came home; `{name}` is their names |
| `counted_them_home` | "They are back. I counted them twice." | +3 | 72 | linear | 1 | none | `SortieReturned` of a party with nobody missing: everyone who stayed |
| `one_short_at_the_gate` | "They came in at the gate, and I went on counting. My friend was not with them." | −5 | 336 | halflife | 1 | loss | `SortieReturned`: the friends of each of the dead who stayed at home |
| `one_short_on_the_road` | "We walked home one short. I kept looking round." | −5 | 336 | halflife | 1 | loss | `SortieReturned`: the friends of each of the dead who were on the raid themselves |
| `cold_side_of_the_bed` | "The other side of the bed is cold." | −2 | 168 | halflife | 1 | none | `SortieLeft`: the spouse of one who went |
| `empty_chair` | "There is an empty chair at supper. I know whose." | −2 | 120 | halflife | 1 | none | `SortieLeft`: the friends of those who went, who stayed |
| `they_are_late` | "They should have been back by now." | −3 | 120 | halflife | 1 | none | `SortieOverdue`: the friends and the spouses of those who went |
| `friend_in_a_cage` | "{name} is in a cage, and I am at supper." | −4 | 672 | halflife | 1 | none | `CaptiveHeld`: the friends and the spouse of the one held; `{name}` is his |
| `friend_out_of_the_cage` | "{name} is back. There is less of him, but he is back." | +7 | 336 | linear | 1 | pride | `CaptiveReturned`: his friends and his spouse; `{name}` is his |
| `home_from_the_cage` | "I am home. Do not ask me about the soup." | +8 | 336 | linear | 1 | comfort | `CaptiveReturned`: himself |
| `robbed_neighbours` | "We robbed people who sold us cheese." | −3 | 336 | linear | 1 | none | `PlaceSacked` of a settlement: everyone but the greedy |
| `robbed_them_well` | "We robbed people who sold us cheese. It was good cheese." | +2 | 168 | linear | 1 | wealth | `PlaceSacked` of a settlement: the greedy |
| `friend_with_the_neighbours` | "{name} is with the people we robbed. Somebody should say sorry." | −2 | 336 | halflife | 1 | none | `CaptiveHeld` with `until`: the friends and the spouse of the one held; `{name}` is his |
| `friend_sent_home` | "They sent {name} home. With a loaf." | +5 | 168 | linear | 1 | social | `CaptiveReturned`, `sent`: his friends and his spouse; `{name}` is his |
| `home_from_the_neighbours` | "They gave me supper every night and never once shouted. It was awful." | +3 | 336 | linear | 1 | comfort | `CaptiveReturned`, `sent`: himself |
| `kept_awake_by_crickets` | "The crickets sang all night." | −1 | 12 | halflife | 1 | comfort | `Slept` within `CRICKET_RADIUS` of a built cage with a creature that sings in one (08 § Habits, signal) |
| `warm_in_qiviut` | "Warm, in this cold." | +2 | 12 | halflife | 1 | comfort | `DwarfOutdoorsIn` a cold snap, the dwarf in `qiviut_cloth`, in place of `bitter_cold` |

## Announcement flags

`announce: true` for `made_masterwork`, `hearth_lit`, `raid_repelled`, `argued`, `glad_of_relic` (its line names the relic: '3 dwarves: "Grimsong is ours now. Just what I like."'), and every sulk. Everything else is visible only in the dwarf's thought list and the mood panel. `stood_in_the_ribs` is not flagged: its event, `RibsEntered`, is a note of its own ("{dwarf} stood inside the ribs of something enormous."), and the flag would say it twice; no more is `legendary`, whose event's own line holds its words (10 § Skills).

## Consistency check with the mood formula

A dwarf with every need met, no bedroom (−2), unclothed (−3) and three deaths (−15 halflife) sits at 55 − 20 = 35 (Unhappy) and climbs within a week. The same dwarf with a decent bedroom (+3 per night), meals in a decent hall (+2), ale (+3) and a chat (+3) rests around 55 + 11 = 66 (Content). Reaching Ecstatic (85) needs a fine or grand hall, fine meals and drinks, a friend, a mist garden and a masterwork or two: 55 + 40 (capped) − 0 + 8 (grand hearth hall) = 103 → clamped 100.

## Whims

What the Thane may wish for in a season ([10](../02-systems/10-dwarves.md) § The Thane's whim). `kind` `stock`: at least `count` units of the item type, of the material when one is named, of the quality or better when one is named, in stock at some hour of the season or made in it (`any` item: worn, borne or built too); `room`: `count` built buildings of the type (and of the second type, when the row names two), of the material when one is named, whose item is of the quality or better when one is named, inside a zone of the zone type (a `hearth_hall` or `dining_hall` row's also anywhere in the room the hearth stands in; the Thane's own when it says so; a featherbed is a bed made up with feather bedding and a feather pillow, 14 § Beds); `tier`: the zone (the hearth hall) one room tier above its tier at the draw; `engraved`: every smoothed tile of the Thane's own zone (its floors and the walls on its border) engraved; `smoothed`: every tile of natural stone of the hearth hall's zone, or of the Thane's own, (its floors and the walls on its border) smoothed or engraved. `winter`: `first`, a row the winter of Year 1 is drawn from; `last`, drawn in the winter of Year 1 alone, when no `first` row is possible. `text` fills `{whim}` in the whim's announcements. A row is possible when its item type is in the content and the fortress has one such item in stock (a `stock` row of one unit, a `room` row), or a built workshop with a recipe the fortress knows ([12](../02-systems/12-workshops-and-professions.md) § Studies) that makes that type (of the named material, when the recipe fixes its output's material) from inputs at hand: in stock, or made one step away from what is in stock; `any` item is possible with any built workshop that makes quality goods from inputs at hand. A row of a quality also takes a dwarf skilled enough to roll it, and the featherbed a bedding and a pillow of feathers at hand. A `tier` row is possible while the hearth is built and its hall is below royal; an `engraved` row while the Thane owns a bedroom with a smoothed tile not yet engraved; a `smoothed` row while the hall has from `SMOOTH_HALL_MIN` to `SMOOTH_HALL_MAX` rough tiles of stone, or the Thane's bedroom from `SMOOTH_ROOM_MIN` ([10](../02-systems/10-dwarves.md) § The Thane's whim). A row the Thane did not get last season is not drawn the next: another possible row is, or none.

| id | kind | what | count | winter | text |
|---|---|---|---|---|---|
| `whim_lantern` | room | `lantern` in a `dining_hall` | 1 | — | "a lantern in the dining hall" |
| `whim_mead` | stock | `drink` of `mead` | 20 | — | "a barrel of mead" |
| `whim_ivory_statue` | room | `statue` of `ivory` in a `hearth_hall` | 1 | — | "a statue of ivory in the hall" |
| `whim_fine_meal` | stock | `fine_meal` | 20 | — | "fine meals for everyone" |
| `whim_cheese` | stock | `cheese` | 10 | — | "a store of cheese" |
| `whim_spirits` | stock | `drink` of `deepfire` | 10 | — | "something strong" |
| `whim_masterwork` | stock | any item of masterwork quality | 1 | — | "a masterwork, any masterwork" |
| `whim_featherbed` | room | `bed` made up with feathers in the Thane's `bedroom` | 1 | — | "a featherbed" |
| `whim_statue_hall` | room | `statue` in a `hearth_hall` | 1 | first | "a statue in the hall" |
| `whim_hall_tier` | tier | the `hearth_hall` one tier above its tier at the draw | 1 | first | "a grander hearth hall" |
| `whim_engraved_room` | engraved | every smoothed tile of the Thane's `bedroom` engraved | 1 | first | "an engraved bedroom" |
| `whim_fine_furniture` | room | `table` and `chair` of fine quality in a `dining_hall` | 1 | — | "a fine table and chair in the dining hall" |
| `whim_superior` | stock | any item of superior quality | 1 | — | "something superior, of anyone's make" |
| `whim_smooth_hall` | smoothed | the natural stone of the `hearth_hall`, floors and walls | 1 | first | "a smooth hearth hall" |
| `whim_smooth_room` | smoothed | the natural stone of the Thane's `bedroom`, floors and walls | 1 | last | "a smooth bedroom" |

## Habits

What a lingerer does each night, by its first trait ([10](../02-systems/10-dwarves.md) § The lingering, which has the rules of each); a trait without a row has no habit. `text` is Look's line.

| id | trait | text |
|---|---|---|
| `puts_away` | `tidy` | "Tidy: puts one loose thing away each night." |
| `moves_a_mug` | `messy` | "Messy: leaves a mug where it should not be." |
| `keeps_company` | `gregarious` | "Gregarious: good company for whoever sits near." |
| `keeps_its_room` | `solitary` | "Solitary: does not share the room gladly." |
| `keeps_watch` | `brave` | "Brave: keeps watch from here." |
| `rattles_a_door` | `timid` | "Timid: tries the door at night." |
| `takes_its_share` | `greedy` | "Greedy: still takes its share. One mug a night." |
| `walks` | `restless` | "Restless: a different place each night." |
| `weeps` | `sensitive` | "Sensitive: weeps." |

## Wishes

What lets a lingerer go besides a grave ([10](../02-systems/10-dwarves.md) § The lingering, which has when each may be drawn and what grants it). `text` is Look's line; `{killer}`, `{skill}` and `{dwarf}` are the lingerer's own.

| id | text |
|---|---|
| `my_killer` | "The hall kills {killer}." |
| `my_work` | "A masterwork of {skill} is made here." |
| `my_friend` | "{dwarf} comes to sit a while." |
| `my_grudge` | "{dwarf} pours one out. They had words." |
| `a_grave` | "A coffin, or a name on a slab." |
