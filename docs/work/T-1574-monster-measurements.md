# T-1574 — Measure the new animals and the visits

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** T-1568, T-1571 · **Status:** open

Part of [T-1564](T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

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
