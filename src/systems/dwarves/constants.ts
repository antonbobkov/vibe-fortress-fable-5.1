/**
 * 10 Dwarves tuning constants: every row of `02-systems/10-dwarves.md` § Tuning constants,
 * verbatim.
 */

import { TICKS_PER_YEAR } from '@core/constants';

export const ADULT_AGE_YEARS = 12;
/** Per level-up. */
export const ATTRIBUTE_DRIFT = 1;
/** Days at hunger 100 before damage. */
export const STARVE_DAYS = 7;
export const DEHYDRATE_DAYS = 3;
export const EAT_TICKS = 60;
export const DRINK_TICKS = 40;
export const SLEEP_HOURS = 7;
/** 10 § Sleeping: the bedtime sends a dwarf to bed only with rest above this (twenty hours awake at Endurance 50). */
export const SLEEP_NEED_MIN = 40;
/**
 * 10 § Behavior selection steps 2 and 5: an alert's order holds a soldier's want-level hunger, thirst or rest
 * back, and a shelter without a free bed holds a civilian's rest, only to this share of the way from the want
 * threshold to the critical one (hunger and thirst 67.5, rest 75), where 15 counts the need as neglected (T-767's
 * margin). Past it the soldier serves the need and comes back, and the civilian sleeps on the shelter's floor:
 * about as long a hold as the want-to-critical span gave before T-1128 slowed the needs.
 */
export const HOLD_MARK_SHARE = 0.5;

/** 16 § Squads, a station: the share of an active squad's fit members, rounded down, who are at its station while others eat, sleep and sit (*unmeasured*). */
export const STATION_SHARE = 2 / 3;
/**
 * 10 § Behavior selection step 5 (T-1176): the longest stretch an alert's order holds a soldier at its post. Past
 * it the soldier is relieved: it serves its hunger, thirst or rest below their hold marks, or with none over its
 * want takes a drink, a meal or a seat in the hall, and comes back to a new watch. Below T-1128's two days, so a
 * rested soldier of high Endurance, whose wants do not reach their marks in two days, still leaves its post.
 */
export const WATCH_HOURS = 24;
/** 10 § Behavior selection step 5 (T-1555): a raider within this many steps of way of a soldier, on any level, is a fight that puts its relief off (unmeasured). */
export const WATCH_FOE_TILES = 20;
/** Ticks from one look at the way up out of a cavern that is kept out of to the next (18 § Cavern monsters, Keep out). */
export const WAY_UP_LOOK_TICKS = 50;
/** Ticks from one look of whoever is below to the next for a wound there to hold or bind (18 § Cavern monsters, Keep out, *The wounded*). */
export const WOUND_LOOK_TICKS = 10;
/** 10 § Sleeping: the percent sleeping on the floor rests at, below every bed's. */
export const FLOOR_REST_PERCENT = 85;
export const TALK_TICKS = 80;
/** Ticks between two scans for talks in passing. */
export const TALK_CHECK_TICKS = 10;
/** `creature-brains.md` § startNeed social: wait up to 200 ticks. */
export const SOCIAL_WAIT_TICKS = 200;
/** `creature-brains.md` § startNeed joy: visit the hearth for 100 ticks. */
export const HEARTH_VISIT_TICKS = 100;
export const SIT_TICKS = 100;
/** Social, comfort or joy at this level sends a dwarf to sit in the hearth hall before ordinary work. */
export const LEISURE_MARK = 75;
/** After a hall errand that left one of the three at the mark, no other before work for this long; nor a social errand after one that found nobody. */
export const LEISURE_RETRY_TICKS = 600;
/** Ticks a dwarf stays tipsy after a drink of spirits (two hours). */
export const TIPSY_TICKS = 100;
/** A tipsy dwarf walks and works this much slower, percent. */
export const TIPSY_SLOW_PERCENT = 10;
export const IDLE_TICKS = 50;
/** Tiles (path distance). */
export const DINING_SEARCH_RADIUS = 40;
/** Tiles, horizontal Chebyshev from the dwarf: how far the drink search looks for water. */
export const DRINK_SEARCH_RADIUS = 64;
/** Levels up or down the near search for water reaches (10 § Eating and drinking). */
export const DRINK_SEARCH_LEVELS = 8;
/** Tiles a dwarf leaving rising water searches for a dry one. */
export const WATER_FLEE_NODE_LIMIT = 2048;
/** A job at priority 1–2 is done before a want-level need. */
export const NEED_DEFER_PRIORITY = 2;
export const NEED_RETRY_TICKS = 50;
/**
 * 10 § Eating and drinking: a want-level hunger or thirst ranks the places of this many of the nearest
 * items of its kind (and every well and dining chair in reach) by legal steps from the dwarf.
 */
export const NEED_PATH_CANDIDATES = 8;
/** Tiles the breadth-first search of that ranking visits; a place beyond it ranks by straight-line distance. */
export const NEED_PATH_NODE_LIMIT = 4096;
/** The same for the search of a way to food or drink round the foe, while a hostile party is on the map; a place beyond it has none. */
export const RAID_PATH_NODE_LIMIT = 16384;
export const THREAT_RADIUS = 8;
/** Ticks after its last flight from a hostile during which a dwarf takes no job that begins within the hostile's reach (§ Behavior selection, step 1). */
export const FLED_AVOID_TICKS = 200;
/** Ticks between two looks of a civilian in hiding for a way the foe has found to it (§ Behavior selection, step 1). */
export const HIDE_LOOK_TICKS = 10;
/** Ticks a civilian hides from a wild beast that sleeps before he lets it lie and goes about (§ Behavior selection, step 1, *Let it lie*): three hours. */
export const LET_LIE_TICKS = 150;
/** Ticks without a melee or ranged attack opportunity before a civilian leaves combat. */
export const CIVILIAN_COMBAT_TIMEOUT_TICKS = 200;
/** Ticks a civilian ignores a hostile after giving up a fight with it that it cannot win (§ Behavior selection): a day. */
export const GIVE_UP_TICKS = 1200;
/** °C: below it at the wagon, idling and floor sleep go to the nearest covered floor instead (§ Behavior selection, step 9, Out of the cold). */
export const COLD_SHELTER_C = -15;
/** Hours in a row outdoors below 17's `COLD_INJURY_C` after which a civilian breaks off its work to warm up under a roof (§ Behavior selection, step 7). */
export const COLD_WORK_HOURS = 10;
/** Tiles (horizontal Chebyshev) round the wagon's tile within which an idle dwarf with the wagon as its idle goal stands (§ Behavior selection, step 9). */
export const WAGON_STAND_RADIUS = 3;
/** Legal tile visits in the civilian escape fallback search. */
export const CIVILIAN_FLEE_NODE_LIMIT = 256;
/** The most tiles of a shut space in which a dwarf is found shut away from its foe (§ Behavior selection, *Shut away from the foe*). */
export const SHUT_SPACE_NODE_LIMIT = 4096;
/** Maximum legal tile visits in the search of a dwarf running from a fire for ground that cannot burn. */
export const FIRE_FLEE_NODE_LIMIT = 2048;
/** Ticks after its last flight from a fire during which a dwarf takes no work and starts no want near a fire. */
export const FIRE_AVOID_TICKS = 200;
/** Tiles, horizontal Chebyshev on one level: how near a burning tile makes a job's tile or a need's target unfit for such a dwarf. */
export const FIRE_AVOID_RADIUS = 3;
/** `10` § Relationships: the closeness (talk count) at which two dwarves become close friends. */
export const FRIEND_TALKS = 5;
/** `10` § Relationships (T-1264): the close friends a dwarf keeps, its spouse aside. */
export const FRIENDS_MAX = 5;
/** `10` § Relationships (T-1264): the most closeness two dwarves reach; a friend at it untalked to is an acquaintance again after four fades. */
export const TALKS_MAX = 8;
/** `10` § Relationships (T-1264): days between fades, when every closeness falls by one. */
export const TALK_FADE_DAYS = 7;
/** `10` § Relationships: days a grudge lasts after the argument that made it (T-1411). */
export const GRUDGE_DAYS = 28;
/** `10` § Titles: a talk in the hearth hall while the Thane stands there relieves this much more social need (T-1402). */
export const THANE_SOCIAL_BONUS = 20;
/** `15` § Tiers and effects: an Ecstatic dwarf's talk relieves this much more of its social need (T-1402). */
export const ECSTATIC_SOCIAL_BONUS = 10;
/** `10` § Needs, joy: relief of a step into mist (`DwarfFeltMist`, once per `MIST_THOUGHT_COOLDOWN`) (T-1403). */
export const MIST_JOY = 30;
/** `10` § Needs, joy: how often it is looked who sees a fall in the hall (*unmeasured*). */
export const FALL_LOOK_TICKS = 10;
/** `10` § Needs, joy: days before a view over a cavern moves the same dwarf again: a season (*unmeasured*). */
export const VIEW_AGAIN_DAYS = 28;
/** `10` § Needs, joy: relief of a step beside a warm spring from outside its reach (`DwarfNearSpring`) (T-1403). */
export const WARM_SPRING_JOY = 30;
/** `10` § Needs, joy: relief of a fine meal (T-1404). */
export const FINE_MEAL_JOY = 20;
export const WARDEN_TRAINING_BONUS_PERCENT = 25;
/** Items heavier than 3 × the carrier's size units halve speed. */
export const HEAVY_ITEM_DENSITY = 3;
/** Ticks. */
export const MIST_THOUGHT_COOLDOWN = 1200;

/** `10` § Eating and drinking: thirst a drinkable plant (cactus pulp) relieves, half of water's 80. */
export const CACTUS_THIRST_RELIEF = 40;

/** `10` § Concepts, likes (`15` § Likes): the chance a dwarf likes two things, not one, in thousandths. */
export const LIKES_TWO_PERMILLE = 500;

/** `14` § Carry the hearth: the hours of the day in which the embers are fetched, from and before. */
export const EMBERS_FROM_HOUR = 10;
export const EMBERS_TO_HOUR = 16;
/** `14` § Carry the hearth: who walks behind the fire at most, and how many a busy hall spares from their work. */
export const EMBERS_WALKERS = 16;
export const EMBERS_FEW = 8;
/** `14` § Carry the hearth: ticks the carrier waits at the old hearth for the hall to gather; ticks between one walker and the next; ticks the fire waits at the new hearth for them all. */
export const EMBERS_GATHER_TICKS = 100;
export const EMBERS_GAP = 14;
export const EMBERS_LAY_TICKS = 200;
/** `14` § Carry the hearth: the pace of the walk, in percent of a dwarf of middling Agility's. */
export const EMBERS_PACE_PERCENT = 70;

/** `10` § Mourning: the mourners a wake calls at most. */
export const WAKE_MAX = 12;
/** `10` § Mourning: ticks a dwarf stands by a coffin or slab. */
export const GRAVE_VISIT_TICKS = 50;
/** `10` § Social, comfort, joy, At the pyre: how far off a pyre on fire draws a dwarf with no work, how far from it they stand, and how many at once. */
export const PYRE_WATCH_FAR = 24;
export const PYRE_WATCH_RING = 2;
export const PYRE_WATCHERS = 12;
/** `10` § Mourning: hours of daylight that must be left for a visit to a grave outdoors (*unmeasured*). */
export const GRAVE_DAYLIGHT_HOURS = 2;
/** `10` § Mourning: the names the Night of Names' line tells, the latest first. */
export const NAMES_READ = 3;
/** `10` § Mourning, The Night of Names: how far round the hearth, in its sight, the hall gathers where its own tiles are full (*unmeasured*). */
export const NAMES_RADIUS = 4;
/** `10` § Mourning, The Night of Names: ticks the reading waits for a reader on the way, from the sunset (*unmeasured*). */
export const NAMES_WAIT_TICKS = 150;
/** `10` § Mourning: names from which the reading "took a while". */
export const NAMES_LONG = 10;
/** `10` § The lingering: the most dead that linger at once; the others wait (the price never passes `unburied_dead`'s). */
export const LINGERERS_MAX = 4;
/** `10` § The lingering: how far a dwarf sees a lingerer, in tiles on its level, with line of sight. */
export const LINGER_SEE_RADIUS = 8;
/** `10` § The lingering: tiles a haunt that cannot be stood on may move. */
export const HAUNT_SHIFT = 3;
/** `10` § The lingering, habits: the nights a lingerer keeps its habit, a season. */
export const LINGER_HABIT_DAYS = 28;
/** `10` § The lingering, The line of the week: days the log is silent of the dead before it speaks of one again (*unmeasured*). */
export const LINGER_LINE_DAYS = 7;
/** `10` § The lingering, habits: how far a lingerer reaches for a loose thing, a mug or a door (*unmeasured*). */
export const HABIT_RADIUS = 6;
/** `10` § The lingering, habits: how near a dwarf sits for company, or sleeps in its room. */
export const HABIT_NEAR = 2;
/** `10` § The lingering, habits: how far weeping is heard. */
export const WEEP_RADIUS = 4;
/** `10` § The lingering, habits: how far from the door its rattling is heard. */
export const RATTLE_RADIUS = 8;
/** `10` § The lingering, habits: the social relief of an evening by a `gregarious` one, a talk's plain relief. */
export const COMPANY_RELIEF = 40;
/** `10` § The lingering, wishes: the level of a craft from which a dwarf may wish for a masterwork of it. */
export const WISH_SKILL_LEVEL = 10;
/** `10`: Inspiration: the level of a making skill it needs. */
export const INSPIRE_MIN_LEVEL = 7;
/** `10`: Below this level nobody has an idea before `INSPIRE_FROM_YEAR`; places, budget and days held grow from it. */
export const INSPIRE_MASTER_LEVEL = 12;
/** `10`: The first year in which a dwarf below `INSPIRE_MASTER_LEVEL` may have an idea. */
export const INSPIRE_FROM_YEAR = 3;
/** `10`: Days after the hall's last idea in which only a master may have another: two seasons, whatever day of theirs the idea falls on. */
export const INSPIRE_HALL_REST_DAYS = 50;
/** `10`: The most an inspired design's budget can be: the relic's. */
export const INSPIRE_BUDGET_MAX = 6;
/** `10`: A master's chance of inspiration a season, permille. */
export const INSPIRE_BASE_PERMILLE = 250;
/** `10`: What each level over `INSPIRE_MIN_LEVEL` adds to it. */
export const INSPIRE_LEVEL_PERMILLE = 30;
/** `10`: Offers the hall may have unanswered. */
export const INSPIRE_UNANSWERED_MAX = 3;
/** `10`: Days to answer an offer; "not now" starts them again, once. */
export const INSPIRE_OFFER_DAYS = 28;
/** `10`: Days an accepted inspiration is held. */
export const INSPIRE_HOLD_DAYS = 168;
/** `10`: Days each level over `INSPIRE_MASTER_LEVEL` adds. */
export const INSPIRE_HOLD_PER_LEVEL = 14;
/** `10`: Days each point of its budget adds. */
export const INSPIRE_HOLD_PER_BUDGET = 7;
/** `10`: Days a master has no new inspiration after a work. */
export const INSPIRE_REST_DAYS = 56;
/** `10`: The same after a lapse or a no. */
export const INSPIRE_REST_SHORT_DAYS = 28;
/** `10`: Bench time of an inspired work. */
export const INSPIRE_WORK_TICKS = 10000;
/** `10`: Added to the maker's quality roll for an inspired work. */
export const INSPIRE_QUALITY_BONUS = 20;
/** `10`: The chance, permille, that a type or metal the master likes is the design's. */
export const INSPIRE_LIKE_PERMILLE = 700;
/** `10`: Lines of its needs the hall may be short of when it is offered. */
export const INSPIRE_MISSING_MAX = 1;
/** `10`: Days before an offer lapses that a note says so. */
export const INSPIRE_WAIT_ANSWER_DAYS = 7;
/** `10`: The same before a hold lapses. */
export const INSPIRE_WAIT_HOLD_DAYS = 28;
/** `10`: The priority of the job of an inspired work. */
export const INSPIRE_PRIORITY = 3;
/** `10` § The Thane's whim: the least rough stone tiles of a hearth hall the Thane wishes smoothed, and the most (*unmeasured*). */
export const SMOOTH_HALL_MIN = 8;
export const SMOOTH_HALL_MAX = 160;
/** `10` § The Thane's whim: the least rough stone tiles of the Thane's own bedroom for the first winter to wish it smooth (*unmeasured*). */
export const SMOOTH_ROOM_MIN = 4;
/** `10` § The Thane's whim: the room score a hearth hall may lack of its next tier for the first winter to wish for it (*unmeasured*). */
export const FIRST_WINTER_TIER_GAP = 40;
/** `10` § The Thane's whim: the most tiles counted as the room the hearth stands in, the nearest first. */
export const HEARTH_ROOM_MAX = 400;
/** `10` § The Thane's whim: the room score a hearth hall may lack of its next tier for each dwarf of the hall, for a grander one to be wished for (*unmeasured*). */
export const WISH_TIER_GAP_EACH = 25;
/** `10` § The Thane's whim: the day of a season on which the wish of the last is told missed and the next is drawn. */
export const WISH_DAY = 2;
/** `10` § Inspiration: the first and the last day of a season its idea may come on; the day is drawn as the season turns. */
export const INSPIRE_FIRST_DAY = 3;
export const INSPIRE_LAST_DAY = 9;
/** `10` § The Thane's whim: how long a row wished for is not wished for again while there is anything else, two years. */
export const WISH_AGAIN_TICKS = 2 * TICKS_PER_YEAR;
/** `10` § The Thane's whim: food for each dwarf in stock below which the Thane does not wish for fine meals (*unmeasured*). */
export const WISH_MEAL_FOOD_EACH = 3;
/** `10` § The Thane's whim: days before winter's end that a wish not yet met is told again. */
export const WISH_REMIND_DAYS = 7;
/** `10` § The midwinter feast: the day of winter it is offered, and the last on which a hall that was not calm still hears of it. */
export const FEAST_OFFER_DAY = 4;
export const FEAST_OFFER_LAST_DAY = 9;
/** `10` § The midwinter feast: a hall of more dwarves than this has the more to lay in, and is offered it early. */
export const FEAST_LARGE_HALL = 30;
/** `10` § The midwinter feast: the day of autumn from which a large hall is offered it, and any hall in its first year, which has a study, seats and a brew still to see to. */
export const FEAST_EARLY_OFFER_DAY = 22;
/** `10` § The midwinter feast: the day of winter it is held, and the last to which an alarm puts it off. */
export const FEAST_DAY = 14;
export const FEAST_LAST_DAY = 18;
/** `10` § The midwinter feast: the drinks it takes for each adult (*unmeasured*). */
export const FEAST_ALE_EACH = 5;
/** `10` § The midwinter feast: the most seats it asks for; a larger hall eats by turns. */
export const FEAST_SEATS_MAX = 40;
/** `10` § The midwinter feast: of a hundred of the ale and of the meals it asks, what a feast that is not a poor one has. */
export const FEAST_FAIR_PERCENT = 50;
/** `10` § The midwinter feast: ticks an adult who came is tipsy, half a day (*unmeasured*). */
export const FEAST_TIPSY_TICKS = 600;
/** `10` § The midwinter feast: how many hours it lasts from its sunset, past midnight: a dwarf walks some seven tiles an hour, and sleepers come late. */
export const FEAST_HOURS = 8;
/** `10` § The midwinter feast: how it went is told once everyone who can come sits at the tables, so many hours after sunset at the soonest and at the latest. */
export const FEAST_TOLD_HOURS = 2;
export const FEAST_TOLD_LAST_HOURS = 6;
/** `10` § The midwinter feast: every so many ticks of the evening, whoever has not come and is free now is called again. */
export const FEAST_CALL_TICKS = 10;
/** `10` § The midwinter feast: a barrel of a drink that last winter's table did not have makes the next winter's great again (*unmeasured*). */
export const FEAST_NEW_DRINKS = 20;
/** `10` § The midwinter feast: days back a burial still has the hall drink to its dead first. */
export const FEAST_MOURN_DAYS = 28;
/** `10` § The harvest evening: the day of summer it is offered, and the last of autumn on which a hall that was not calm still hears of it. */
export const HARVEST_OFFER_DAY = 15;
export const HARVEST_OFFER_LAST_DAY = 3;
/** `10` § The harvest evening: the day of autumn it is kept, and the last to which an alarm or a wake puts it off: before a large hall hears of midwinter. */
export const HARVEST_DAY = 19;
export const HARVEST_LAST_DAY = 21;
/** `10` § The harvest evening: hours from its sunset to its end, and to the line that tells of it, at the soonest and at the latest. */
export const HARVEST_HOURS = 7;
export const HARVEST_TOLD_HOURS = 1;
export const HARVEST_TOLD_LAST_HOURS = 4;
/** `10` § The harvest evening: hours between the evening's line and the tale, and the tale and the scene; and the hour of the morning's. */
export const HARVEST_LINE_HOURS = 1;
export const HARVEST_MORNING_HOUR = 7;
/** `10` § The harvest evening: how many things it asks for besides crops, of drink, meat, the yard and fish. */
export const HARVEST_OTHERS = 2;
/** `10` § The harvest evening: a hall of more dwarves than this is asked for more kinds of crop, and burns another log for each so many (*unmeasured*). */
export const HARVEST_LARGE_HALL = 30;
export const HARVEST_KINDS = 2;
export const HARVEST_KINDS_LARGE = 3;
/** `10` § The harvest evening: a basket is a unit for each so many dwarves, and at least and at most so many. */
export const HARVEST_SHARE = 2;
export const HARVEST_BASKET_MIN = 4;
export const HARVEST_BASKET_MAX = 30;
/** `10` § The harvest evening: of meat, fish or what the yard gives, one part in so many of a basket (*unmeasured*). */
export const HARVEST_PART = 4;
/** `10` § The harvest evening: a kind of the bushes is asked for where they bear so many baskets of it, for they stand all over the map. */
export const HARVEST_WILD_SPARE = 2;
/** `10` § The harvest evening: the drinks it takes for each adult: too few to feel in the morning. */
export const HARVEST_DRINKS_EACH = 2;
/** `10` § The harvest evening: the logs of its fire. */
export const HARVEST_LOGS = 4;
/** `10` § The harvest evening: colder than this out there, and the hall stays by its hearth. */
export const HARVEST_COLD_C = 1;
/** `10` § The harvest evening: the fire stands so many steps from the way out, at the least and at the most, with the hall between so many tiles of it. */
export const HARVEST_NEAR = 4;
export const HARVEST_FAR = 16;
export const HARVEST_RING_MIN = 2;
export const HARVEST_RING_MAX = 5;
/** `10` § The harvest evening: how many tiles the way out is looked for through. */
export const HARVEST_SEARCH_TILES = 40000;
/** `10` § The harvest evening, The seed: units more that a plant of a kind gives whose best was put by (*unmeasured*). */
export const HARVEST_SEED_BONUS = 1;
