# T-1623 — Wild animals still kill in an unarmed hall at peril 0, and two may come in one month

**Closed:** 2026-12-25.

**Source:** T-1574's measurements, 2026-12-24 · **Size:** S · **Needs:** T-1574 · **Status:** open

## What was measured

Run 51709243480: a careful year in each of the 14 biomes, eight seeds an arm, with no armed party about and the dwarves kept fed (`test/perf/t1574_monsters.test.ts`, `biomes`).

- **Deaths at peril 0.** 0.56 ± 0.11 dwarves a hall-year with the later animals, 0.55 ± 0.14 without them. The later animals are not the cause: the wolf, the boar, the snow leopard and the crocodile are. The line was 0.083. These halls keep no squad.
- **Two in a month.** At peril 3 the taiga has 4.2 ± 0.2 dangerous arrivals a year; the line was 4, and the difference is one standard error. A new species waits for an old one's quiet spell, but an old one does not wait for a new one's (08 § Habits, *One quiet spell*), so in five of eight halls a warg pack and a wolf pack or a bear came within nine days of each other.

## What to do

1. My pick: at peril 0 a wild animal that attacks a dwarf breaks off after its first wound, as a beast let be does (18 § The ground a beast keeps). It stays a fright, and an unarmed hall loses close to nobody.
2. My pick: one quiet spell for both, the old species held back too. It moves the later rolls of worlds that have fauna, so goldens change; do it together with another change that re-records them.

## Done when

The same run gives under 0.083 deaths a hall-year at peril 0, and no biome is over 4 arrivals a year.

## Decision

2026-12-25 (orchestrator): both. A region at peril 0 is a quiet one, and an unarmed hall should lose close to nobody there; the fright stays. One quiet spell for all dangerous animals, old and new.

## Expected, written before the build (2026-12-25)

*The figures before.* The rows of run 51709243480, all 336 of them (112 an arm), read again: deaths a hall-year at peril 0 are 0.79 ± 0.17 with the later animals and 0.64 ± 0.13 without, and 0.88 ± 0.16 at peril 3. The 0.56 and 0.55 above do not come out of them: the difference is as large as two halls, the tundra's sixth (13 dead) and the wetland's second (10 dead), which seem to have been left out or not in yet. What follows is compared with the rows. Two dangerous groups within 28 days: 25 of 112 halls at peril 0, 34 at peril 3.

*What the deaths are.* Nearly all bled out, and most in runs: one wolf pack, ice bear, wolverine or crocodile that stays and kills three to ten over some weeks. Of 88 dead at peril 0, 53 fell in the 10 halls that lost three or more.

*What I expect.*

- Arrivals: no gap under 28 days outside `beastwood`, so at most four a year in any hall, and the taiga at peril 3 at 3.3 to 3.7. Peril 0 loses some 0.1 to 0.2 arrivals a year.
- Deaths at peril 0: a group wounds one dwarf, seldom two in the same moment, and then lets the hall be. With some 2.7 groups a year, perhaps half of which meet a dwarf, that is one wound or two a hall-year. If one lone wound in ten kills, the year has 0.1 to 0.2 deaths: near the line of 0.083 and likely still over it. Then the wounds themselves have to be lighter, and the smallest mercy is the one the great beast let be already has: it holds back, half its harm.
- Deaths at peril 3: unchanged within the noise, but for the arrivals that no longer come (0 to 10% fewer).

## Built, and measured three times (2026-12-25)

The same case, the same biomes and seeds, 112 hall-years an arm. Dead dwarves a hall-year ± its standard error; in brackets the dead of all 112 halls, and the halls that lost any.

| Build | Run | Peril 0, later animals | Peril 0, without them | Peril 3 |
|---|---|---|---|---|
| Before | 51709243480 | 0.79 ± 0.17 (88 in 33) | 0.64 ± 0.13 (72 in 34) | 0.88 ± 0.16 (99 in 40) |
| 1. Breaks off at the first blood; one struck first fights it out; one quiet spell | 51781540295 | 0.161 ± 0.052 (18 in 12) | 0.098 ± 0.038 (11 in 8) | 0.63 ± 0.11 (71 in 35) |
| 2. One struck first breaks off too, once it has drawn blood | 51787395276 | 0.098 ± 0.036 (11 in 8) | 0.054 ± 0.025 (6 in 5) | the same |
| 3. And its blows do a dwarf half their harm | 51790558978 | **0.036 ± 0.018 (4 in 4)** | 0.027 ± 0.015 (3 in 3) | the same |

- *Why each step.* Thirteen of the halls that still lost somebody were played again with every bite in the log. After step 1 most of the dead had been bitten three to eight times by an animal that the hall's own dwarves kept striking. After step 2, 11 of the 27 whom an animal had wounded died, seven of them of a single wound: a wolf's bite in the leg, left open, bleeds a dwarf to death in some 700 ticks. After step 3, 3 of 24 did. So the smallest mercy was the one that a great beast let be already has. An animal that is struck still fights, one bite at a time.
- *Arrivals.* No two dangerous groups within 28 days in any of the 336 halls (before: 25 halls of 112 at peril 0, 34 at peril 3). No hall has more than 4 in its year (before: up to 6). The biome with the most is the dark forest, 3.5 at peril 3; the taiga has 3.25 ± 0.16 there (before: 4.25 ± 0.25). At peril 0, 2.63 a year for 2.85.
- *Peril 3* is the same to the hall in all three runs, so the rules of peril 0 do not reach it. That it is under the figure before is the quiet spell, the code of the days between, and chance; the runs do not part them.
- *Against what was expected.* The break-off alone came out where it was expected (0.1 to 0.2), and the mercy was needed. That the dwarves' own blows would keep a fight going was not foreseen.
- *The price.* Livestock lost at peril 0 went from 0.05 to 0.21 a hall-year: an animal that lets dwarves be is still hungry. That is the rule, and small.
- *Who still dies.* Two of an ice bear's one bite, one of a crocodile, and one (two without the later animals) of another dwarf's hand: in the one such death that was traced the victim had been striking at a wild goat half a day before, so most likely a hunter's stray bolt. That was not followed further.

No world hash and no picture moved, so none was recorded again.
