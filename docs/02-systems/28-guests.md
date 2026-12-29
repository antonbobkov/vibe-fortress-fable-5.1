# 28 Guests

**Owner:** `systems/immigration` · **Depends on:** [10-dwarves.md](10-dwarves.md), [13-items-and-storage.md](13-items-and-storage.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [18-threats-monsters-and-raids.md](18-threats-monsters-and-raids.md), [20-trade-and-caravans.md](20-trade-and-caravans.md), [21-immigration.md](21-immigration.md)

## Purpose

When nothing is the matter, somebody comes to the door who wants something and leaves something behind. It is rare, it is one question, and what comes of it is due to the hall: what it has made, whom it has lost, what it can put on a table. The traveller snowed in ([21](21-immigration.md) § The traveller snowed in) is the oldest of them and the pattern for the rest: the knock, the page, the place by the hearth and at the table. It keeps its own rules; these are the others.

## Concepts

| Term | Meaning |
|---|---|
| **Guest** | A visitor of faction `trader:<civ>` who has asked something of the hall and waits, stays or goes. No foe of the hall's: squads, dogs and traps let one be, as they do a merchant; raiders and wild beasts do not. |
| **Kind** | What they came for: `maker`, `kin`, `mother`, `thane`. |
| **End** | How it came out, `GuestGone.end`: one word, one line of the log, and the one thing the other systems read. |

## Rules

### When

- Once a day, at ten, with a chance that grows by `GUEST_PERMILLE_A_DAY` with each quiet day, up to `GUEST_PERMILLE_MAX`. A quiet day is one since the last guest went and since anything asked something of the player: a raid that came or ended, an ambush, a beast, a caravan, newcomers, an idea, the call for a midwinter feast, a party of ours that came home. So guests fall into the empty weeks, and about as many come in a year as at an even chance. It takes an adult at home, a hearth under a roof with a way in from their people's edge as the doors stand on a quiet day (18's `findHallWay`), the alert `calm`, and nothing newcomers would wait for (21 § Arrival). It takes `GUEST_REST_DAYS` since the last of them went, and `GUEST_QUIET_DAYS` since a raid came or ended or an ambush sprang. A hall that always has somebody to be asked for sees one or two a year; one in a valley that is never quiet sees few or none.
- None comes before day `GUEST_FIRST_DAY` of Year 1, and only kin before Year `GUEST_LATER_YEAR` and in any winter. So a first year has one at the most, and only if somebody has died.
- Who comes is drawn, by `GUEST_WEIGHTS`, among the kinds that have a reason to, never the kind that came last while another could. In summer a Thane's rider is the likeliest of them (`GUEST_THANE_SUMMER`), since a supper to make ready fills the empty weeks, and in spring the less likely for it, so that as many Thanes come in a year as before; in autumn it is too late in the year for one. With no reason nobody comes. All of it is drawn on streams of its own, `28.guest.<day>` and for later draws `28.<what>.<whom>`, from the world seed: a hall that has no guest is as it was, and nothing of the draw is saved.
- The traveller snowed in counts among them, and changes for none of them: no guest comes while one is here, and the rest of `GUEST_REST_DAYS` runs from the day they went. One guest at a time; a Thane on the road holds nobody up but other guests.

### At the door

`GuestCame` is an alert that pauses the game once, as the traveller's knock does ([24](24-ui-and-input.md) § Announcements and the log). They stand on the first tile under a roof past the way in and wait `GUEST_WAIT_HOURS`; no answer is a no. The line says that they wait for one and where it is given, and `GUEST_REMIND_HOURS` before the end, if there has been none, a second alert says that they still do (`GuestLine` `waits`, for a Thane's rider `rider_waits`). `AnswerGuest { answer: 'yes' }` lets them in; `no` turns them away, or sends home one who is in already.

A guest eats a meal and has a drink of an evening, and is in every count of how long the stores last, for the days they still stay (`guestFare`, 21 *In the counts*). `GUEST_HUNGRY_DAYS` evenings running with no food, and they go. Between whiles they sit by the hearth. Nobody goes home in a battle or under an alert: they stay in, and go on the first quiet morning. A leave that is not done in `GUEST_LEAVE_DAYS`, a hall shut up with them in it say, is done then; who lies unconscious does not go.

### The maker

Someone of a trade, of the Mountainhome, who has heard of a piece here: the finest artifact of the hall's that no maker has come for, else a masterwork worth `MAKER_PIECE_WORTH`; one that can be walked up to, and none that no trader would touch (a goblin captain's).

- **Asks:** to look at it. They walk to where it stands or hangs, or to who bears it. With no way there in `GUEST_FIND_DAYS` they go home and tell that there is none (`unseen`).
- **Leaves:** after `MAKER_LOOK_DAYS` with it, a lesson (`lesson`): `MAKER_XP` in their trade for the best of the hall who is still below them, who may have an idea of it (10 § Inspiration, if a place is free and nobody else has one on offer).
- **Buys:** `AnswerGuest { answer: 'sell' }` while it lies free: `MAKER_OFFER_PERCENT` of its worth in gold bars, and it is gone (`sold`). Not while somebody bears it, it is built in, or a job holds it.
- **The surprise:** with `MAKER_THIEF_PERMILLE` they came to take it. They ask where it is kept at night, which is one line of the log and one of the page (`GuestLine` `asks`), and the night after, at `MAKER_THIEF_HOUR`, they take it if it lies free. A soldier on duty who is awake, or a dog, within `MAKER_WATCH_TILES` of the piece stops them, and one within half that on their way out (`caught`: the piece is dropped where they stand). Else they are off the map with it, and the line comes then (`robbed`; 13 records it stolen). To take it up, build it in, post a guard, tie a dog there or send them home is all as good.

### Kin

A brother, a sister, an uncle, an aunt or a cousin of one of the hall's dead, with their name: `KIN_AFTER_DAYS` after the death and no more than `KIN_YEARS` years. The dead may be a guest who died here: their people come to ask. Nobody is asked for twice, nor one burnt on a pyre, who lacks no grave.

- **Asks:** for the grave: a coffin with the body in it, or a slab with the name.
- **With one** they sit by it `KIN_SIT_DAYS`, and leave their silver mug (`sat`); with `KIN_STAY_PERMILLE` they ask for a bed instead and are a dwarf of the hall (`stayed`), if it takes more.
- **With none** they wait `KIN_WAIT_DAYS` for one, which is time enough to make it. Then they take the body home (`took`): it is at rest, and the hall has no grave to tend; what it wore stays. With no body they can come to they go as they came (`without`).
- **The surprise:** if the dead has not left (10 § The lingering), they sit up a night together, and in the morning there is one of them (`GuestLine` `sat_up`, `LaidToRest { by: 'kin' }`). No grave, no wish.

### The captain's mother

An old goblin with a white cloth on a stick, `MOTHER_AFTER_DAYS` after a goblin captain died here and while his body or his bones still lie about, to `MOTHER_LAST_DAYS`. The next one has heard how the last was answered, and says so (24 § Announcements and the log, *More than one voice*).

- **Asks:** for what is left of him. She eats nothing.
- **A yes:** she walks to where he lies, wraps him up and carries him home (`bones`); if he is gone by then, or there is no way to him, she takes a handful of earth (`earth`). No goblin raid and no siege sets out for `MOTHER_LULL_DAYS`; one that is on its way comes.
- **The surprise:** she has seen the gate. With any trap standing in the hall, the goblins have heard of it from then on, and send one ahead (18, *Heard of the gateway*).
- **A no** costs nothing, and gains nothing.

### The Thane next door

To a hall of `THANE_POPULATION` with a dining hall or a hearth hall, never for a winter: a rider brings word that a Thane of a hall of the Mountainhome means to come in `THANE_WARN_DAYS` with four of their people, to be feasted. The rider waits for the answer as a guest at the door does. A no costs a little of their regard (`declined`); no answer costs nothing, and nobody comes (`no_word`).

- **Asks** for an evening: drink and good meals for the whole hall and themselves, and seats, as a midwinter feast does (10 § The midwinter feast), a hall to eat in, dining hall or hearth hall, of tier `THANE_HALL_TIER` or better, and a bed for each that nobody owns. The page counts it all afresh, and of the meals those that will still be good that evening: at `THANE_LAST_HOUR` of the first day the Thane can be here. From the yes to that evening the hall keeps its good meals while there are no more of them than it and the guests take: a hungry dwarf takes one only when it finds nothing else, and one that would not keep till then before the others (10 § The midwinter feast), and the page says so. `THANE_SOON_DAYS` before, a line says what is wanting still.
- They come on foot from their edge at `THANE_HOUR`, armed as their people's caravan guards are. While the road is not quiet they put it off, a day at a time, to `THANE_PUT_OFF_DAYS` (`turned_back`); so they do while something hunts near their way in (21 § Arrival, Hunters on the way), but for the last of those days.
- **The evening.** They stand by the tables. At `THANE_FEAST_HOUR`, or up to `THANE_LAST_HOUR` once it is quiet and they are in, everyone sits down (`GuestFeast`, which 10 holds as it holds midwinter: the drink and the meals of all are set out and used, who comes is fed, and nobody is late for a wound). All there: `great`; less than half the drink or the meals: `poor`; else `fair`.
- **Leaves** at `THANE_LEAVE_HOUR`: for a great evening a fine piece of steel, for a fair one a barrel of black ale, for a poor one their thanks. What they say at home is most of it.
- **The surprises:** a foe who has been seen within `THANE_FIGHT_TILES` of any of them is theirs too, and then the evening does not matter (`fought`: steel, and the best of words). And where the drink did not run short, with `THANE_LEFT_PERMILLE`, they count themselves at home and are one short: the last of them was under the table and is a dwarf of the hall (`GuestLine` `left`).

### What they say at home

Every end has its worth with the guest's people ([20](20-trade-and-caravans.md) § Tuning constants, `GUEST_REP`; reasons `guest_well` and `guest_ill`). A guest who dies here, whoever killed them, costs `REP_GUEST_DIED` (`GuestDied`, reason `guest_died`), and is one of those whose kin may come. If the first of a Thane's company dies, the others carry the word home (`bereft`). The goblins have no regard to lose.

## State

`ImmigrationState.guests`, missing before the first and in older saves: `now` (who they are, the phase `word`, `road`, `door`, `guest` or `leaving`, the ids of those on the map, who walks where, and what they have done), `last` and `lastKind`, `asked` and `seen` (the dead asked for and the pieces shown, the latest 40), `stirred` (the last fight), and `busy` (when the player was last asked for something; absent: never).

## Interfaces

**Reader.** `immigration.guest()`: who is here, on the way or going, what they want and what there is of it, the hours they wait; or null. `immigration.supperGuests()`: how many the hall is to feast on an evening to come, else 0. `immigration.supperAt()`: the tick by which they sit down.

**Commands.** `AnswerGuest { answer }`: `yes`, `no` or `sell`, else `bad_setting`; `no_guest` with nobody to answer, or to sell to; `precondition_failed` for a piece that does not lie free.

**Events consumed.** `HourPassed`, `CreatureDied`, `RaidArrived`, `AmbushSprung`, `RaidEnded`, `BeastArrived`, `CaravanArrived`, `ImmigrantsArrived`, `InspirationOffered`, `MidwinterOffered`, `SortieReturned`.

**Events emitted.** `GuestCame`, `GuestLetIn`, `GuestLine`, `GuestFeast`, `GuestGone`, `GuestDied`; `ImmigrantsArrived { …, guest }` for one who stays, which is no wave.

**Registrations.** `GuestCame`, `GuestFeast`, `GuestDied`, the arrival of a Thane, the word that an answer is still wanting and a theft are alerts; the rest are notes.

## Player-facing behavior

- A line in the units panel while there is something to say to them; `[h]`, a click on it or on the line of their coming opens their page: who they are, what they want, what it takes and what may come of it, and the answers (`ui-screens/panels.md` § Units, Guests).
- What may go wrong is on the page in plain words. What will is not.
- The All tab lists them as guests; Look says what they are here for; Help has a word on them (§ Later).

## Tuning constants

Checked with `test/unit/immigration/guests.test.ts`, which walks each kind from the door home and counts how often they come: 1.5 to 2.2 a year for a hall that always has somebody to be asked for and is never at war. The days on which six bot halls of four years were asked for something, 7 to 18 a year, were measured with `test/perf/t1800_quiet_weeks.test.ts`.

| Name | Value | Meaning |
|---|---|---|
| `GUEST_FIRST_DAY` / `GUEST_LATER_YEAR` | 57 / 2 | The first day of all, for kin, and the year from which the others come |
| `GUEST_REST_DAYS` / `GUEST_QUIET_DAYS` | 30 / 10 | Days since the last guest, and since the last fight. Measured: about one guest a year in bot halls at every peril, 1.1 to 1.6 in saved ones ([the unmeasured](../../reports/audits/2026-12-27-the-unmeasured.md)) |
| `GUEST_PERMILLE_A_DAY` / `GUEST_PERMILLE_MAX` | 6 / 90 | What each quiet day adds to the day's chance, and its most |
| `GUEST_WAIT_HOURS` / `GUEST_REMIND_HOURS` | 24 / 6 | They wait for an answer, and are told of again so long before the end |
| `GUEST_HUNGRY_DAYS` | 2 | Evenings with no food, and they go |
| `GUEST_LEAVE_DAYS` | 3 | Days a leave may take |
| `GUEST_FIND_DAYS` | 2 | Days they look for a way to what they came for |
| `GUEST_WEIGHTS` | kin 6, mother 6, maker 4, thane 2 | Who comes, of those who can (*unmeasured*) |
| `GUEST_THANE_SUMMER` | 7 | A Thane's weight in summer. Drawn for 3,000 years against a weight of 4 all year, for halls with three or four of the reasons: the same guests a year within 1 percent, the same Thanes within 5, and 62 to 74 percent of their riders in summer instead of 40 to 56 |
| `MAKER_PIECE_WORTH` | 250 | Marks a masterwork must be worth to be heard of (*unmeasured*) |
| `MAKER_LOOK_DAYS` | 3 | Days they look at it |
| `MAKER_OFFER_PERCENT` | 160 | What they pay, of its worth (*unmeasured*) |
| `MAKER_THIEF_PERMILLE` / `MAKER_THIEF_HOUR` / `MAKER_WATCH_TILES` | 300 / 3 / 8 | One who came to take it, the hour, and how near a watch must be (*unmeasured*) |
| `MAKER_XP` | 200 | The lesson (*unmeasured*) |
| `MAKER_SKILL_MIN` / `MAKER_SKILL_MAX` | 8 / 11 | Their level in their trade (*unmeasured*) |
| `KIN_AFTER_DAYS` / `KIN_YEARS` | 12 / 2 | From the death to the knock |
| `KIN_WAIT_DAYS` / `KIN_SIT_DAYS` | 6 / 2 | Days they wait for a grave, and sit by one |
| `KIN_STAY_PERMILLE` | 250 | One who stays (*unmeasured*) |
| `MOTHER_AFTER_DAYS` / `MOTHER_LAST_DAYS` | 6 / 112 | From the captain's death to the knock |
| `MOTHER_LULL_DAYS` | bones 28, earth 14 | Days no goblin raid sets out (*unmeasured*) |
| `THANE_WARN_DAYS` / `THANE_SOON_DAYS` / `THANE_PUT_OFF_DAYS` | 18 / 3 / 6 | From the word to the day, the reminder, and how long they put it off |
| `THANE_PARTY` | 5 | The Thane and four more |
| `THANE_HOUR` / `THANE_FEAST_HOUR` / `THANE_LAST_HOUR` / `THANE_LEAVE_HOUR` | 10 / 18 / 22 / 9 | They come, sit down, at the latest, and go |
| `THANE_POPULATION` / `THANE_HALL_TIER` | 10 / 3 | A hall worth a visit, and the hall to eat in they look for: Fine (*unmeasured*) |
| `THANE_LEFT_PERMILLE` | 350 | One is left under the table (*unmeasured*) |
| `THANE_FIGHT_TILES` | 10 | How near a foe is theirs |

## Extension points

- A kind is a reason in `drawGuest`, a walk through the hours in `Guests` and its lines: nothing else asks what kinds there are.
