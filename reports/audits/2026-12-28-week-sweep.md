# The week's sweep, 2026-12-21 to 12-28

What a week of features merged on light tests did to the game: long halls played by the script, every played save of older versions, and random play, on GitHub. "Before" is 5b59b533f (12-21), "now" is f09211090 (12-27) unless a line says otherwise.

## In short

- **It holds.** No crash in a hall played by the script, no broken rule in twelve halls of nine years (one false alarm), and all 668 old saves load, run thirty days and save again.
- **One crash was found, in random play,** and mended: goods of no known material stopped the harvest evening. A player cannot get such goods; a test hall made them.
- **Three ways a loaded game parted from the same game played on** are mended.
- **It is much faster:** a tick in Year 5 costs 5.1 ms instead of 9.1.
- **Ambushes at the front door killed more dwarves at perils 1 to 3** than a week ago; at peril 4 far fewer die. With the newest code and the script mended, ambushes kill 61 in six nine-year halls, not 149; a week ago it was 35. The script, which called its soldiers late, is only a small part: on the same code, mending it took ambush deaths in twelve nine-year halls from 162 to 138. Soldiers crowd onto one stair, and that is the game's (T-1836).
- **Deaths in raids and sieges at perils 1 to 3 are up too,** and that is not explained: 55 a week ago, 86 on 12-27, 120 tonight, most of tonight's in two halls. The mended script is not the cause.

## What was tested

| What | How much | Result |
|---|---|---|
| Halls played by the script, nine years, before and now | 12 seeds each, perils 0 to 4 | no crash, no broken rule |
| The same, five years, for the cause of the deaths | 10 seeds, on 9 commits | below |
| A save loaded beside the game played on | 25 times in each hall | the game parted in 5 halls, all one fault, mended; not tried again in tonight's halls |
| Old saves of the play-tests | 668: load, 30 days, save, load | all load; 3 partings, 3 causes, mended |
| Property tests | more runs, other seeds | all pass |
| Random play | days, raids, screens, things, worlds | 12-27: 1 crash, 4 partings; tonight, the seeds with a crash or a parting again and new ones: neither |

## Mended

| Fault | What a player saw | Commit |
|---|---|---|
| Goods of no known material on the harvest evening | the game stops (not reachable in play, as far as I can see) | a692e1f1c |
| What nobody can reach stayed on the list of things to haul, but not after a load | nothing; a loaded game went another way | 5226c4221 |
| A hearth carried off cold still counted 52 in the wealth, but 0 after a load | wealth 52 too high for good | 8fcbaf128 |
| A hunter's shot counted from the tick before; right after a load it gave no event | nothing; a loaded game went another way | 90080836d |
| The checker raised false alarms (raiders waiting at the road, eggs in a nest box, rotten eggs) | nothing | 5e0e5c519, 8042bda6e |
| Random play put goblins and dwarves into walls and heaps it had built itself, which looked like a dwarf shut in stone for 74 days | nothing; tests only | bae6157e7 |
| The script stood its squad down at the alarm, called it 150 ticks later, and did not lock the inner doors of an old tunnel | nothing; test halls only | 2ee1f345c |

## Is it still the same game?

Means of 12 pairs of halls, by year:

| | | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Y7 | Y8 | Y9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Dwarves | before | 16 | 41 | 63 | 74 | 73 | 70 | 68 | 71 | 71 |
| | now | 14 | 39 | 63 | 73 | 77 | 78 | 78 | 78 | 77 |
| Deaths | before | 0.6 | 0.6 | 4.5 | 4.0 | 8.9 | 8.3 | 7.6 | 4.8 | 7.2 |
| | now | 1.7 | 0.4 | 3.2 | 6.1 | 3.9 | 6.0 | 4.2 | 4.1 | 4.9 |
| Raiders, no thieves | before | 7 | 20 | 40 | 37 | 47 | 56 | 56 | 52 | 56 |
| | now | 7 | 24 | 41 | 48 | 34 | 64 | 48 | 50 | 52 |
| Sieges | before | 0 | 0.2 | 0.4 | 0.3 | 0.2 | 0.5 | 0.6 | 0.3 | 0.5 |
| | now | 0 | 0.2 | 0.5 | 0.3 | 0.2 | 0.7 | 0.3 | 0.5 | 0.4 |
| Wealth, thousands | before | 17 | 55 | 79 | 111 | 138 | 176 | 200 | 245 | 279 |
| | now | 17 | 52 | 85 | 107 | 133 | 152 | 181 | 217 | 230 |
| Tick, ms | before | 1.3 | 3.1 | 6.2 | 7.8 | 9.1 | 9.5 | 9.7 | 8.7 | 8.5 |
| | now | 1.3 | 2.1 | 3.5 | 4.6 | 5.1 | 5.5 | 5.8 | 6.2 | 6.3 |
| Save, packed KB | before | 110 | 146 | 197 | 243 | 278 | 308 | 344 | 373 | 405 |
| | now | 113 | 153 | 220 | 280 | 325 | 360 | 392 | 434 | 471 |

- **Raiders in Year 5 (301 to 403 with T-1818): chance.** Over five years, 16 pairs of halls met 3174 raiders before and 3068 after.
- **Wealth is a fifth lower in Year 9.** I did not look for the cause.
- **Saves grow about as before,** some 40 KB a year, and are a sixth larger.

### Deaths

| Peril | Pairs | Before | Now |
|---|---|---|---|
| 1 to 3 | 6 | 90 | 235 |
| 4 | 3 | 441 | 161 |
| all 12, with peril 0 | 12 | 557 | 414 |

At perils 1 to 3, deaths within four days of an ambush went from 43 to 155, with as many ambushes (91 and 94) and goblins (853 and 879). Cave spiders killed 22 more; 5aac2d9ad has ended that.

Ten seeds at perils 1 to 3, five years, commit by commit:

| Commit | Dead | Median | By spiders | Soldiers dead in ambushes | Others dead in ambushes | Ambushes with 5 dead or more |
|---|---|---|---|---|---|---|
| 5b59b533f, 12-21 | 170 | 6 | 0 | 11 | 36 | 0 |
| 66e82b7c8, 12-24 | 122 | 9 | 0 | 11 | 38 | 2 |
| 470721886, 12-26 | 187 | 13 | 15 | 43 | 55 | 5 |
| b4197db65, 12-27 | 148 | 13.5 | 19 | 29 | 60 | 5 |
| 0de97b18c, 12-27 | 209 | 21.5 | 39 | 35 | 76 | 5 |
| ecf9fd135, 12-27 | 114 | 9 | 0 | 35 | 40 | 1 |
| 982ff3f7b, 12-28 | 185 | 11 | 0 | 27 | 49 | 3 |
| the same, T-1833's call off | 168 | 9 | 0 | 39 | 75 | 8 |
| the same, T-1833's call and T-1696 off | 178 | 9 | 0 | 41 | 72 | 9 |

One lost hall moves such a sum by 50 to 100 (p3-2 lost 103 on 982ff3f7b, 66 of them to one raid), so read the median and the ambushes.

Tonight, on 982ff3f7b with the script mended (2ee1f345c), the same ten seeds:

| Arm | Dead | Median | Soldiers dead in ambushes | Others dead in ambushes | Goblins fallen in ambushes | Ambushes with 5 dead or more |
|---|---|---|---|---|---|---|
| the old script | 185 | 11 | 27 | 49 | 119 | 3 |
| the mended script | 95 | 9.5 | 23 | 41 | 213 | 3 |
| the same, T-1630 off (four strike from one tile) | 146 | 8.5 | 26 | 83 | 189 | 1, with 53 |
| the same, T-1678 off | 136 | 10.5 | 42 | 50 | 229 | 2 |

- **Keep T-1630 and T-1678.** Taking either off saves nobody: the medians are within chance, and without T-1678 more soldiers die (42 against 23). T-1660 cannot matter here: it acts for a squad set to hold, which the script never does (one hall played without it was the same to the last death).
- **Soldiers still fall mostly on the stair,** 10 of 23, crowded onto one tile. That is T-1836.

Nine-year halls, dead in all:

| Hall | 12-21 | 12-27 | Tonight |
|---|---|---|---|
| p1-1 | 15 | 52 | 31 |
| p1-2 | 0 | 6 | 42 |
| p2-1 | 21 | 15 | 67 |
| p2-2 | 12 | 45 | 8 |
| p3-1 | 14 | 61 | 8 |
| p3-2 | 28 | 56 | 25 |
| all six | 90 | 235 | 181 |
| of them in ambushes | 35 | 149 | 61 |
| in ambushes with 5 dead or more | 0 | 8 | 2 |
| all others, mostly raids and sieges | 55 | 86 | 120 |

p1-2 lost its 42 to two sieges of 32, in Years 6 and 9, the second of which got down into the halls. The hall of 12-27 met two as large and lost six; the one of 12-21 met none. p2-1 lost 22 to one raid of 24, on day 675.

Is the mended script to blame for the raids? No. Twelve halls of nine years, old and mended script on the same code:

| Script | Dead | Median | In ambushes | Soldiers among them | All others | Ambushes with 5 dead or more |
|---|---|---|---|---|---|---|
| old | 368 | 25 | 162 | 63 | 206 | 7 |
| mended | 333 | 24.5 | 138 | 50 | 195 | 4 |

p1-2 is the same to the last death with either. p2-1 lost 10 with the old script and 67 with the mended one; p3-2 lost all 103 of its dead and the hall with it by Year 5 with the old one, and 25 with the mended one. A single raid decides such a hall. The mended script is a little better at ambushes and no worse elsewhere, so it stays.

## Left

| What | Where |
|---|---|
| Soldiers crowd onto a stair's end and bleed out there one by one | T-1836, being built |
| A haul goes again and again to a dwarf shut in beside the holder (64 times in a day) | [task](../../docs/archive/tasks/T-1845-a-haul-to-one-shut-in-beside-the-holder.md) |
| A healer turns back from the same patient thirty times in a day, with a foe about | [task](../../docs/archive/tasks/T-1846-a-healer-turns-back-thirty-times.md) |
| Goods lie kept for work that nobody takes up | [task](../../docs/archive/tasks/T-1847-goods-kept-for-work-nobody-takes-up.md) |

Seen in random play, and not followed up:

- Esc did nothing to be seen, once, with a stretch of map selected (four cases). It lets the selection go first, and most often that shows.
- A dwarf slept on the floor three nights with a bed free (12-27).
- A tile to be smoothed was "out of reach" for more than a day with a free tile beside it (12-27, seed 7009).

## Not looked at

- Halls played by a person: the script never sends a party abroad for long, never sets a squad to hold, and never makes splints (broken bones there wait up to 119 days).
- The screens, but for one random run of them.
- The Windows build.
- Why wealth is lower.
- Why raids and sieges kill more than a week ago.
- A load beside the play in long halls with the mends in. The two old saves that parted and the random play were tried again, and play the same.
