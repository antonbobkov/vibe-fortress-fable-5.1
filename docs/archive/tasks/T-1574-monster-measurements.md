# T-1574 — Measure the new animals and the visits

**Closed:** 2026-12-25.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** T-1568, T-1571 · **Status:** open

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

What § 12 leaves after the build tasks: dangerous arrivals a year by biome, wildlife deaths at peril 0, what rats and each habit cost, a passage of forty and tick time, the paired sweep.

## Done when

Each figure of § 12 is measured, and what was off is changed.

## Plan, written before the runs

The code measured is 320494525, with instruments added in `test/perf` alone. The older sweep to pair with is run 51665227975 (f97987247, master of 12-24 11:38). It is the right one: the first commit of the monsters batch is two and a half hours younger. But the raid changes of the day (T-1555 to T-1558, T-1561 to T-1563, T-1576 to T-1579) lie between the two as well, so what the batch does is read from *who killed*, not from the sum. The sweep of 2afb6d451 (run 51676634319) stands between them: the raid changes, the first twelve animals and the giant.

Each figure has a line past which it counts as off:

1. **The paired sweep** (`three_years_seeds`, shifts 0 to 150, now with `monster_watch.ts`). Off: animals or beasts of the batch kill more than 0.25 dwarves a three-year hall at any peril; at peril 0, where nothing else changed, spirit is down by 3 or more, wealth by 10% or more, or the living by two noises; the time a tick takes is up by more than 10% a dwarf-day.
2. **Great beasts** (the scripted hall for eight years at perils 1 to 4 in three biomes, and the schedule alone with all eight beasts at the renown those halls had). Off: under 2 or over 11 years between two visits; at peril 2 a first visit before Year 4 or after Year 7 on the mean; a dwarf dead by a beast that nobody struck, other than the hound's own; a visit that takes more than 2% of the hall's wealth; one beast more than 60% of the visits where three or more can come.
3. **Dangerous arrivals** (`t1574_monsters.test.ts`, `biomes`: a careful year in each of the 14 biomes, eight seeds, no armed party, nobody hungry; perils 0 and 3, and peril 0 without the batch). Off: more than 4 a year on the mean in any biome; more than 0.083 deaths a hall-year at peril 0 (the design's 0.25 a three-year hall), or a rise of more than two standard errors over the year without the batch.
4. **Pests** (counted in 1 and 3). Off: rats eat more than 5% of what the hall eats; any other takes more than 1% of the hall's wealth a year; nothing taken at all by a species in the years it was there.
5. **The spring wave** (`feast`: twelve scripted halls, the offer let go, taken up as they are, and taken up with seats and meals lent). Off: a wave of the great feast more than 4 larger on the mean than the one without; a hall that dies of thirst or hunger after it and not without it; more than 7 days more without drink.

## Results

Halls are scripted ones unless said. The lines are those of the plan, not moved after the runs.

**1. The paired sweep** (51722472584 on 6d0199487 against 51665227975; 80 halls each; the day's raid changes lie between). Verdict *pass*: deaths +0.25 (± 12.79), living +26.75 (± 36.3).

| Peril | Deaths a hall | Living | Spirit | Wealth | Dead by the batch's animals or beasts |
|---|---|---|---|---|---|
| 0 | 0.11 → 0 | 70 → 73 | 64.9 → 64.1 | 90k → 90k | 0 |
| 2 | 4.18 → 3.75 | 63 → 61 | 63.0 → 62.3 | 87k → 86k | 0 |
| 4 | 11.9 → 12.5 | 49 → 52 | 61.4 → 62.0 | 66k → 64k | 0 |

An earlier sweep (51709219950, cancelled after 37 halls) had the boar kill 10 dwarves in 12 halls at peril 2. That is the rule changed below. Wolves and bears, which are not of the batch, killed 30 at peril 2 and 10 at peril 4.

*Tick time.* Against the base sweep a dwarf-day took 7.8%, 13.7% and 16.2% longer at perils 0, 2 and 4: over the line of 10% at two of the three, but with the day's raid changes in it and each hall on another machine. With and without the batch on one machine (51769677781, eight pairs, the order swapped): +8.2% (± 4 with the order taken out; whichever plays second is some 13% slower). So the batch is under the line on the mean, and 10% is not ruled out.

**2. Great beasts.** Twelve halls of eight years (51724017739, three biomes at perils 1 to 4): 23 visits, two dwarves dead, both by the boar. Forced visits (51721555456, all eight beasts, one after another, to six grown halls that gave no order): 48 visits, two dead, one by the boar and one by the black hound. None by the giant, the roc, the drake, old root, the wyrm or the troll. A visit took at most 40 food and 40 drink, 36 crops, 20 wood or 32 of a hoard, and broke up to six things (the troll and the drake); what the broken things were worth was not measured. The schedule alone (51757287454, 13 biomes, 2,000 halls each, at the renown of the eight-year halls): 4.4 to 4.6 years between visits at peril 1, 3.3 at 2, 2.7 to 3.2 at 3 and 2.2 at 4, never under 2; the first at peril 2 in Year 4.3 to 4.7. No beast has over 60% where three can come. In the grassland, the tropical forest and the desert only one ever comes.

**3. Wild animals** (51709243480; 14 biomes, eight seeds an arm, no squad): 2.4, 2.9 and 3.1 dangerous arrivals a year at peril 0 without the later animals, at peril 0 and at peril 3. By biome 1.0 to 3.5; the taiga at peril 3 has 4.2 ± 0.2, over the line. Deaths a year 0.55 ± 0.14, 0.56 ± 0.11 and 0.84 ± 0.18: the later animals add none at peril 0, but the level is over the line. The savanna's hyenas (0 → 0.62 ± 0.42) are within two standard errors. Both that are off are in [T-NEW](../../work/T-NEW-wildlife-at-peril-0.md).

**4. Pests.** What rats eat, in units for every 100 meals of the hall (three years; most of it raw plants left loose):

| Rule | Run | Peril 0 | Peril 2 | Peril 4 |
|---|---|---|---|---|
| One to 40 units, twelve at most, a unit a day | 51709219950, 37 halls | 12.3 | 17.6 | 70.0 |
| One to 80, eight at most, a unit in two days | 51722472584, 80 halls | 8.8 | 13.6 | 22.9 |
| The same, and none in the first two days | 51757284396, 20 halls | 2.5 | 7.9 | 15.4 |
| One to 120, eight at most, a unit in four days, none in the first four | 51764753288, 20 halls | 1.0 | 1.5 | 3.8 |

The last is what the game has. Single halls still go over the line of 5 (three of 20, the worst 12.9). Magpies took things worth 2,000, 830 and 1,100 a hall in three years, under 1% of its wealth a year. Troop monkeys took 695 a year in the tropical forest, up to 2,116 in one hall, before they were slowed; what they take now was not measured, nor what share of those halls' wealth it was. The bone vulture, the hyena and the wolverine took next to nothing.

**5. The spring wave** (51719596021, twelve halls an arm): 6.2 come with no feast, 6.3 after one as the hall can give it, 9.1 after a great one. No hall was a day without drink or lost anyone to hunger or thirst in any arm. In two of the twelve the feast could not show: one had no wave in any arm, one the full twelve in all.

## What was changed

- **A beast let be drives off, and does not fight the hall** (18 § The ground a beast keeps). It struck at whoever came near, a soldier on duty struck back, and it then fought everybody: ten dead in one visit of the boar. Now a blow struck in its defence starts no fight, it does half its harm, minds nobody for a day after a hit, and dwarves at work leave its ground.
- **Rats** (08 § Vermin): one for 120 units and eight at most (from 40 and twelve), a unit every four days (from one a day), and none in the first four days.
- **Monkeys**: they take once a day, from twice.
- **The three-year script** builds a workshop that raiders wrecked again. Without that a hall died of thirst with its still gone, which was no fault of the game.
