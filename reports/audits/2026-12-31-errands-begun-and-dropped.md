# Errands begun and dropped

Where does a dwarf begin an errand and drop it, over and over, without getting anywhere? The largest case was a dwarf in shelter who is told there is work and is
given none: he stands still, or gets up from his bed or his talk every few ticks. It is mended: 4,231 dwarf-hours before, 356 after. Seven more faults of the kind are
mended. The largest case left is an errand whose way leads past a foe, and it is filed.

## How it was looked for

A probe plays saves on and notes each errand and each job that ends within a few ticks, or without progress, and is begun again. It groups them by kind and by the
line of code that ended them. 48 saves of the play-tests 57 to 68, five days each, three ways: as saved; with the Hearth alert for a day; with the alert for half a day
and every cavern with a beast in it kept out of. 144 runs, some 869,000 dwarf-hours on each side.

"Before" is `54ad36bd5`, "after" is `0849e8c4e` (run 52944328502). The after side also holds the merges T-1892 to T-1895, which touch the first year's hints and feast.

A dwarf-hour here is an hour in which the dwarf was in such a loop. It is not always an hour lost: one who looks up from his seat every ten ticks still rests a little.

## What was found

| Dwarf-hours before | After | What | |
|---|---|---|---|
| 4,231 | 356 | Told there is work, given none: the work lies outside the shelter under fire (1,088 h of refusals), in a cavern kept out of (763 h), or wants a tool he does not carry | **mended**; what is left is several idle dwarves who look at one job, and the first takes it |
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

¹ T-NEW-an-errand-whose-way-leads-past-a-foe. ² T-NEW-a-soldier-sent-to-and-fro.

The hours for a foe go up and down with how each siege falls out: the largest rise is one save, where a caravan brings 21 crated animals and twenty dwarves set out for
them past the same goblin.

## Pairs of rules that disagree

| Pair | What was found |
|---|---|
| Shelter, and keep out | the drink (mended) |
| Work, and shelter, keep out, fire | the word that there is work did not ask what the giving of it asks (mended). A job made in a cavern after the order stayed open for days, and nobody was told why (mended: it says "kept out" within the hour) |
| Reserved and stored goods, and the hospital | the last crutch and splint (mended) |
| Duty, and flight; drill, and the ward | mended, both |
| Duty, and hunger | nothing found: with every squad on duty for two and a half days no soldier went to and fro between his post and a meal, but for a foe at the door ² |
| Forbidden tiles, and a bed, a seat, company | a bed behind forbidden tiles was set out for each hour or two, and the dwarf lay down elsewhere only when he dropped at 100 (mended: he takes another bed, or the floor). A drink there was never a trouble |
| Locked doors, forbidden goods | nothing found that wastes more than a tick: a dwarf whom the player locks in looks for a way once an hour |
| Burrow-like areas | the game has none but the shelter and the caverns; nothing further to disagree |

The 48 saves hold 13 locked doors, 36 forbidden goods and not one forbidden tile. So they were played once more, two and a half days each, with every third door locked,
the ground of every fifth door and a quarter of all loose goods forbidden, and every squad on duty (run 52948789118, some 144,000 dwarf-hours on each side). That run is
what showed the bed.

## Do the mends cost lives?

None that can be shown. One siege of the probe (`67-s44-wi24`, Hearth alert) ended with 63 dwarves where it had ended with 80. So the twelve saves with a fight in them were
fought again, each with twelve different rolls, with and without the alert, before and after the mends: 288 pairs, two and a half days each (run 52948738081).

| Of a siege | Before | After | Change (middle 95 of 100) |
|---|---|---|---|
| dwarves lost | 4.73 | 4.56 | −0.17 (−0.87 to +0.31) |
| of them soldiers | 2.75 | 2.81 | +0.05 (−0.14 to +0.25) |
| foes killed | 10.62 | 10.49 | −0.13 (−0.55 to +0.24) |

The siege that had looked bad loses 9.8 before and 10.0 after: it was chance. The before of this table is `245891f79`, so that the mends are all that differs. The mend of the
bed came later, and touches no hall without forbidden tiles.

## The long halls

What was expected before it was run: halls part company with the base at their first alarm or siege, and their averages stay where they were. No more deaths, a little less
tiredness and loneliness in the years with sieges.

FILL-SWEEP

## Not looked at

- Beasts and wild animals that wander: they have nowhere to get to.
- Halls younger than their first autumn, beyond the two saves there are.
- Whether a player notices: nobody played the mended game by hand.
