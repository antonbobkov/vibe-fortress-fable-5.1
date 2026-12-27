# T-1818 — When most things are fine, fine means nothing

**Closed:** 2026-12-27.

**Source:** the measure of [T-1814](T-1814-an-idea-needs-a-master-nobody-has.md) · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Since a bench keeps its hand, halls grow masters, and in Year 5 of the script's halls 62% of what is made is fine or better, where it was 22%; masterworks went from 148 to 342 a hall, most of them meals; wealth from 180k to 333k. Raids did not grow. The rolls for quality were set when the work went round and nobody passed level 7.

## What to find out

1. The same by craft: how much of it is the cook, whose best hand stands at 18 to 20.
2. What the wealth buys: whether a hall of Year 4 or 5 can now buy whatever it wants of every caravan.
3. What a fine and a masterwork meal do for the mood, and whether that makes moods too easy.

## Done when

In Year 5 about a third of a hall's goods are fine or better, a masterwork is something the log may well speak of (a few in a season, not one a day), and a master is still plainly better than a journeyman. What saved halls own already stays as it is.

## What was wanted, written before the figures

In Year 5 of the six halls of the script, on the mean:

1. Of all goods made, counted as T-1814 counted them, 28 to 40% are fine or better.
2. Masterworks: 8 to 24 a year in a hall, all crafts together; none of them only by the hundredth stew.
3. Of a level 15's pieces at least twice as many are superior or better as of a level 8's; a level 20 makes a masterwork now and then, a level 10 never.
4. The smith's and the mason's pieces are as T-1814 has them, and the roll does not move up to level 10.
5. Wealth between 180 and 333 thousand, better below 280; renown between 350 and 400; raiders as chance allows.
6. The first idea in Year 3 or 4, and one or two a year.
7. The mean mood of Years 4 and 5 not more than 3 points under T-1814's, and not under what was before it.
8. What a hall's goods buy of a caravan not over T-1814's, near what it was before it.
9. A save loses nothing.

If two of these cannot both be had, 3, 4 and 9 come before 1, and 1 before 5.

## What was found

Six halls of the three-year script played five years, two at each peril (measure runs 52124355938 and 52128551042). "Before" is this code with the hand rule of T-1814 off. Year 5, a hall a year:

| | Before | With masters (T-1814) | Now |
|---|---|---|---|
| Meals: jobs, fine or better, masterworks | 758, 12%, 0.7 | 688, 80%, 201 | 570, 39%, 0 |
| Crafts to look at | 333, 55%, 143 | 303, 58%, 101 | 295, 72%, 12 |
| Tools | 9.5, 16%, 0 | 10.7, 11%, 0 | 9.3, 20%, 0 |
| Armour | 8.0, 23%, 0 | 9.3, 16%, 0 | 7.3, 25%, 0 |
| Cut gems | 3.0, 28%, 0 | 2.7, 69%, 0 | 3.2, 68%, 0 |
| All goods, plain ones too: fine or better | 20% | 60% | 39% |
| Masterworks | 144 | 302 | 12 |
| Best cook, by hall | 10 to 14 | 18 to 20 | 7 to 10 |
| Wealth (meals in stock) | 168k (58k) | 278k (172k) | 145k (65k) |
| Renown | 335 | 337 | 237 |
| Made goods for sale; caravans they buy whole | 51k; 61% | 86k; 100% | 41k; 72% |
| The same in Year 4 | 38k; 94% | 57k; 100% | 34k; 83% |
| Mood in Year 4; Year 5 | 65.4; 65.8 | 64.7; 65.2 | 65.2; 64.2 |
| Raiders; parties; dead, all six halls | 269; 27; 9 | 301; 27; 12 | 403; 30; 6 |
| Ideas offered in Years 3, 4, 5, all six halls | 13, 14, 11 | 9, 13, 11 | 9, 9, 13 |

1. The rise was the cook's: of 158 more masterworks a hall the kitchen made all, and all of the wealth's rise was meals in stock. The crafts were not new to it: the script's one crafter stood at 18 to 20 before T-1814 too, and made 143 masterworks a year.
2. With T-1814 a hall of Year 4 or 5 could buy every caravan whole, on its meals; without them one in ten.
3. The quality of a meal does nothing for the thoughts: `ate_lavish_meal` goes by the kind of meal. A masterwork eaten or rotted made its cook grieve (`masterwork_lost`), so the many masterwork stews cost a little mood.

## What was changed

- Kitchen work teaches less: a job 2, a fine meal 3, a lavish meal 4, a feast 6 (6, 10, 15 and 20 before). For its time cooking taught as other crafts do; it is the number of jobs that made every cook a legend.
- A level above 10 adds 2 to the quality roll, not 5. Up to 10 nothing moves. A masterwork at the bench comes from level 18, for a legend one time in seven; an idea can bring one from level 9. Ideas roll as they did, every level counting 5: one or two a year are no flood. (The measured halls still rolled them by the new curve.)

Both were needed: with the kitchen alone, the crafter's halls keep some 90 masterworks a year; with the curve alone, four meals in five stay fine. A lavish meal at 3 was tried in the same run: 33% fine or better, wealth 128k, renown 209, so 4 was kept.

## What was not reached

- Wealth is 145k, under the 168k before it, and renown 237 where 335 was: a master's crafts were most of the renown, and they are worth 2.4 times a common one now, not 3. No curve gives that back and keeps masterworks to a few in a season. Dearer superior and exceptional crafts would, but every saved hall would be richer overnight, and so raided harder; that was left alone.
- Mood in Year 5 is 1.6 under what was before it, and 1.0 under T-1814's.
