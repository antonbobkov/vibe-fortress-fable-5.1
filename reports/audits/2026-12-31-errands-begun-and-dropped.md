# Errands begun and dropped

Where does a dwarf begin an errand and drop it, over and over, without getting anywhere? The largest case is an idle dwarf who is told there is work and is given none:
4,231 dwarf-hours. **It is mended only where the work lies on ground kept out of, about a third of it. The whole mend cost lives in ambushes and was taken out again**
(§ The mend that was taken out). Six smaller faults of the kind are mended. The largest others left are errands whose way leads past a foe, and they are filed.

## How it was looked for

A probe plays saves on and notes each errand and each job that ends within a few ticks, or without progress, and is begun again. It groups them by kind and by the
line of code that ended them. 48 saves of the play-tests 57 to 68, five days each, three ways: as saved; with the Hearth alert for a day; with the alert for half a day
and every cavern with a beast in it kept out of. 144 runs, some 869,000 dwarf-hours on each side.

"Before" is `54ad36bd5`, "after" is `0849e8c4e` (run 52944328502), which still held the whole mend of the first row. The after side also holds the merges T-1892 to T-1895, which touch the first year's hints and feast.

A dwarf-hour here is an hour in which the dwarf was in such a loop. It is not always an hour lost: one who looks up from his seat every ten ticks still rests a little.

## What was found

| Dwarf-hours before | After | What | |
|---|---|---|---|
| 4,231 | 356 ³ | Told there is work, given none: the work lies outside the shelter under fire (1,088 h of refusals), in a cavern kept out of (763 h), or wants a tool he does not carry | **mended for ground kept out of**, the rest filed ³ |
| 1,681 | 1,954 | A job given up because of a foe, and begun again: hauling 893 and 928 | filed ¹ |
| 592 | 583 | A bed, a meal, a drink or a seat given up because of a foe | filed ¹ |
| 168 | 181 | A soldier's meal, seat or talk ended by a foe who steps in and out at the door | filed ² |
| 108 | 90 | A soldier who sets out for a comrade and turns back, over and over | filed ² |
| 105 | 165 | A rest or a meal ended by the Hearth alert's own rule and begun again, for hundreds of ticks at a time; two saves make the rise | left: the rest between counts |
| 81 | 78 | A field to sow, claimed with no seed to be had | left: a claim costs a tick |
| 72 | 86 | A hunter who follows a quarry that moves | natural |
| 62 | 0 | A raider who goes for a thing, loses sight of it at a corner, turns back and sees it again (warriors 46, archers 16) | **mended** |
| 59 | 0 | A drink in a cavern kept out of (2,623 times, 21 dwarves) | **mended**, T-1896 |
| 34 | 2 | A raider who turns between two marks | **mended** with the one above |
| 28 | 2 | A soldier called to duty as he runs from a foe: one rule pulls him on, the other back, each tick | **mended** |

Times, not hours: a hospital's last crutch or splint was carried out as surplus and brought back as wanted, 245 times before, 0 after. **Mended.** A medic at her
drill, whom a patient calls away and a foe calls back at each tick, shows in the saves only as some of the soldiers' hours; her test counts 24 turns in 25 ticks
before, none after. **Mended.**

¹ T-NEW-an-errand-whose-way-leads-past-a-foe. ² T-NEW-a-soldier-sent-to-and-fro. ³ T-NEW-told-there-is-work-given-none. The 356 is with the whole mend. The code handed
over was played on three saves only, as saved and with no alarm raised: the farm siege with its kept-out cavern goes from 1,123 hours to 2, the wyrm and the siege of Year 9 stay at 10 and 160. The one save
with the cavern had about 1,500 of the 4,231, so some 2,700 are left.

The hours for a foe go up and down with how each siege falls out: the largest rise is one save, where a caravan brings 21 crated animals and twenty dwarves set out for
them past the same goblin.

## Pairs of rules that disagree

| Pair | What was found |
|---|---|
| Shelter, and keep out | the drink (mended) |
| Work, and shelter, keep out, fire | the word that there is work does not ask what the giving of it asks (mended for keep out, the rest filed ³). A job made in a cavern after the order stayed open for days, and nobody was told why (mended: it says "kept out" within the hour) |
| Reserved and stored goods, and the hospital | the last crutch and splint (mended) |
| Duty, and flight; drill, and the ward | mended, both |
| Duty, and hunger | nothing found: with every squad on duty for two and a half days no soldier went to and fro between his post and a meal, but for a foe at the door ² |
| Forbidden tiles, and a bed, a seat, company | a bed behind forbidden tiles was set out for each hour or two, and the dwarf lay down elsewhere only when he dropped at 100 (mended, 173 hours to 0: he takes another bed, or the floor). One with another drink in reach goes to it; one who is shut in sets out for a drink or a meal once an hour and gives up in two ticks (about 100 hours, left) |
| Locked doors, forbidden goods | nothing found that wastes more than a tick: a dwarf whom the player locks in looks for a way once an hour |
| Burrow-like areas | the game has none but the shelter and the caverns; nothing further to disagree |

The 48 saves hold 13 locked doors, 36 forbidden goods and not one forbidden tile. So they were played once more, two and a half days each, with every third door locked,
the ground of every fifth door and a quarter of all loose goods forbidden, and every squad on duty (run 52948789118, some 144,000 dwarf-hours on each side). That run is
what showed the bed; the hours after its mend are of run 52984772708.

## The mend that was taken out

The idle dwarf was told of no work that he would be refused. The loop was gone, he rested and talked more. Then the long halls were played, and more dwarves died in
ambushes.

**The halls.** Twenty of nine years, on the code of `53366a9e0` with every mend, against `245891f79`, its direct parent (runs 52952259082, 52962143966, 52988994771):

| Dead a hall | Before | With every mend | Change (middle 95 of 100) |
|---|---|---|---|
| in ambushes | 12.3 | 17.0 | **+4.70 (+1.35 to +8.35)** |
| of them soldiers | 4.95 | 5.10 | +0.15 (−1.10 to +1.35) |
| in raids and sieges | 10.3 | 6.95 | −3.35 (−11.4 to +2.65) |
| all | 24.7 | 26.9 | +2.15 (−5.50 to +9.00) |

There are also fewer dwarves in Year 1 (−0.95, −1.60 to −0.40) and Year 2 (−2.90, −5.65 to −0.50). One hall fell, before the mends (p3-3).

One job of four halls (p3-2, p4-1, p4-2, p4-3, all on the parent) failed in run 52962143966: GitHub lost the machine. The four were played again in 52988994771, two to a
job, and all are counted. Against the usual base (`67a18e944`, sixteen merges older) the twelve usual halls show 18.4 dead for 14.1 (+4.33, −0.33 to +10.1); the parent shows
15.1, so those merges are not the cause.

**Which mend.** Ambushes were forced on 16 saves, with ten rolls each, with and without the alert, one mend at a time: 320 pairs for each (run 52986767471).

| Civilians dead a run | Before | After | Change |
|---|---|---|---|
| the word of work | 1.009 | 1.075 | **+0.066 (+0.009 to +0.122)** |
| the raider | 1.009 | 1.019 | +0.009 (0 to +0.019) |
| the medic | 1.009 | 1.012 | +0.003 (0 to +0.009) |
| the drink and the shelter | 1.009 | 1.009 | every run the same |
| the soldier who runs | 1.009 | 0.984 | −0.025 (−0.062 to 0) |

Nearly all the extra dead were running from the raiders. Why the mend does it is not known. The likely reason, not shown: a dwarf who stood rooted stood indoors. The run that
would tell is ready and was never sent, for want of room in the queue.

It had not shown in sieges: twelve saves fought again with twelve rolls each, with and without the alert, 288 pairs (run 52948738081), gave 4.56 lost for 4.73 (−0.87 to +0.31).

## What was not measured

**The code handed over has not been played in the long halls.** The sweep above holds the mend that was taken out. Each mend that stays was tried alone in ambushes, but for three:
the hospital's splint, the bed behind forbidden tiles, and the work on ground kept out of. Neither the halls' script nor the ambushes ever keep out of a cavern by order.

## Do the mends that stay cost lives in ambushes?

Written before anything was played. The halls of the code handed over (run 53015111417) showed 12.3 dead in ambushes for 9.25, +3.00 (0.00 to +6.75), against a parent
without the newer master. Two halls of twelve, p4-2 and p1-1, make 29 of the 36 dead. What is compared, all against `438b4ec1c`, the master the branch stands on:

1. **Forced ambushes**, 16 saves, ten rolls, with and without the alert, 320 pairs an arm: all the mends that stay (`b4982e619`), and alone the splint, the bed, and the work on ground
   kept out of. Asked: dead civilians and dead soldiers a run. An arm that changes no run is cleared; one whose interval lies above 0 is guilty until played again with other rolls.
2. **Each mend alone in ten halls of two years** (perils 1 to 4): which of them changes a hall at all, and when.
3. **p1-1, p3-2, p4-1 and p4-2 played again**, the same game as before on both trees: who died, a soldier or not, out of doors or in, doing what as the ambush sprang, how far from a door;
   and civilians out of doors by the hour while no foe is on the map.
4. **Fresh halls**, seeds never looked at, both trees, once 1 to 3 have said which mends stay. This decides: dead in ambushes a hall, by whole halls.

After 1 to 3 (runs 53029280338 and 53029283227), and before 4, written down again. Another agent found that the hall p4-1, played eight times on one code with only a few dice
rolls thrown away on one day, has between 22 and 46 dead: a single pair of a hall says little. So 4 is not fresh halls, each once, but **the same four halls** (p1-1, p3-2, p4-1, p4-2),
nine years, **by seven other paths of chance** (one to seven rolls thrown away on day 20) on both trees, `438b4ec1c` and `b4982e619`: 28 pairs. (Forty fresh halls were sent first and
called off after three minutes, unread.) The forced ambushes weigh most. Asked of the halls: dead in ambushes, dead in all, civilians out of doors by the hour; and how far the dead of one hall
move on one tree by chance alone. If the interval of the dead in ambushes lies above 0, the splint and the raider, the two that change every hall from its first year or its first raiders, are played alone the same way.

After 4 (run 53053877242) the ambushes were clear (−2.96, −6.43 to +0.61), but the dead in raids and sieges leaned the other way (+3.89, −0.11 to +9.04), from two raids with 42 and 41 dead,
both with the mends. So, written down before it was played: **5. Sieges fought again**, the twelve siege saves of run 52948738081, 24 rolls, with and without the alert, 576 pairs an arm,
against `438b4ec1c`: all the mends that stay, the splint alone, the raider alone. Asked: dwarves lost a siege. An arm whose interval lies above 0 is taken out.

## Not looked at

- Beasts and wild animals that wander: they have nowhere to get to.
- Halls younger than their first autumn, beyond the two saves there are.
- Whether the smaller mends together change anything in a hall of nine years.
- Whether a player notices: nobody played the mended game by hand.
