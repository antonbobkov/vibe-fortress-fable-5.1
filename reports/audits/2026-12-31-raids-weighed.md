# Raids weighed, thieves followed, and a caravan that stayed, 2026-12-31

Three questions from [play-test 71](2026-12-31-playtest-71.md) and its sweep: do raids abroad cost too little ([T-1911](../../docs/archive/tasks/T-1911-raids-abroad-cost-nothing.md)), why do thieves get past soldiers ([T-1914](../../docs/archive/tasks/T-1914-what-thieves-walk-past.md)), and why did a caravan stand at the depot for 21 days?

## The answers

| Question | Answer | Changed |
|---|---|---|
| Is a raid's own fight too kind? | **Not against a camp:** the same soldiers win less often abroad than before their own wall, and where both are sure to win they lose as many. **Against a hold, yes:** 0.4 dead abroad, 1.7 at home, because a hold fights in parts. Play-test 71 won five of five because its soldiers were far better than those places, and the page had said so. | nothing |
| Is the peace worth too much? | **No. It is worth very little:** a camp taken saves 0.3 to 0.5 raids a year, which is 0.1 to 0.2 dead. | nothing |
| Why did six thieves pass the soldiers at the door? | **They never came to the door.** They took what lay outside, on the depot and where goblins had fallen, and the soldiers stood inside. All by the rules. Of thieves who had to come in, 97 of 98 were seen. | nothing |
| Why did the caravan stay? | **It waited out a siege, an iron boar and a raid,** as 20 § Movement has it. Nobody was stuck. The long halls' watch was wrong, and the trade screen said "Leaving in 5 days" for eight days. | the watch, and one line |

**For the owner:** raids (section 1, my pick: leave them) and thieves (section 2, my pick: say it in two lines).

## 1. Raids abroad

### The same two parties, abroad and at home

`test/perf/raid_weighed_arena.test.ts`, 40 fights a case, run 53047024858. Abroad is the raid's own fight: by storm, home again when a third are down. At home the same soldiers hold before the shut gate of a walled yard, and the same goblins in the same arms come from the edge of the map. A quarter of ours shoot. All sizes, armors and skills together (960 fights a cell):

| Place | Won, abroad / home | Dead or taken, abroad / home | When won, abroad / home | Maimed, abroad / home | Of theirs dead, abroad / home |
|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 79% / 99% | 0.9 / 1.2 | 0.7 / 1.2 | 0.02 / 0.00 | 5.9 / 3.1 |
| Bone's Tooth: 13, arms 3 | 49% / 85% | 1.6 / 3.1 | 1.3 / 2.7 | 0.06 / 0.03 | 4.7 / 4.6 |
| Frost's Jaw: 31, arms 2 | 48% / 77% | 1.1 / 3.4 | 0.4 / 2.6 | 0.08 / 0.02 | 12.7 / 11.2 |
| The iron boar | 88% / 100% | 0.3 / 0.8 | 0.2 / 0.8 | 0.19 / 0.00 | 0.9 / 0.5 |
| The black hounds | 82% / 100% | 0.9 / 0.8 | 0.6 / 0.8 | 0.09 / 0.00 | 1.9 / 0.9 |
| A full camp: 17, arms 3 | 33% / 70% | 1.9 / 4.0 | 1.6 / 3.1 | 0.12 / 0.05 | 5.4 / 5.2 |
| A hold: 42, arms 3 | 4% / 8% | 2.1 / 7.8 | 1.6 / 7.1 | 0.07 / 0.11 | 6.6 / 8.9 |
| The largest hold: 47, arms 3 | 2% / 3% | 2.3 / 8.0 | 1.8 / 6.8 | 0.09 / 0.11 | 6.1 / 8.5 |

"Dead or taken" at home counts those who bled to death in the day after, for the yard has no medic: more than half of them in the easy cases, hardly any in the lost ones. Abroad the comrades stop the bleeding. "Won" at home is that the goblins left and somebody of ours stood.

- **It is won less often abroad, everywhere.** The holders stand their ground longer, and a party that has lost a third goes home. At home the band breaks sooner.
- **Where both are sure of winning (36 of 40 or more), a camp costs the same** and a hold much less:

| | Cases | Dead or taken abroad | At home | At home, had nobody bled to death after |
|---|---|---|---|---|
| Dun's Thumb | 15 | 0.6 | 0.9 | 0.4 |
| Bone's Tooth | 5 | 1.2 | 1.5 | 1.1 |
| A full camp | 4 | 1.6 | 1.5 | 1.0 |
| Frost's Jaw | 8 | 0.4 | 1.7 | 1.3 |

- **A hold is kind** because its watch, its archers and its trollkin come one after the other (27 § The fight). Before a wall all 31 come at once.
- **A lost raid costs a third of the party. A lost fight at home costs all of it.** That is the order to turn back, not the reckoning.
- **What decides is the goblins' arms, which go by the peril of the place's own region.** Dun's Thumb and Frost's Jaw lie in regions of peril 2; the hall lies in peril 3 and meets goblins of peril 3 at its door. One grade is worth more than nine goblins more (the table of choices below). That is the likeliest reason why the same soldiers won there and lost people at home, with the numbers: 34 came at once, and an ambush falls on dwarves with no wall near.
- **Strong places are there.** Nine in steel of skill 10 win 5 of 40 at a hold of 42, and 1 of 40 at the largest.

### What the page promises

The page's tries are the raid's own fight on other seeds, so the "abroad" figures above are what it would show. For the play-test's own soldiers, from its saves, 48 tries each:

| Raid | Page | It went |
|---|---|---|
| The Hearthguard and a medic, Dun's Thumb | 48 of 48 won, 0.02 dead | won, 0 dead |
| Both squads and a medic, the iron boar | 48 of 48 won, 0 dead | won, 0 dead |
| Both squads and a medic, the black hounds | 48 of 48 won, 0 dead | won, 0 dead |

These soldiers have skills of 10 to 13 and mostly steel: better than my best case (six of skill 10 in steel lose 0.4 at Dun's Thumb). The first raid and Frost's Jaw have no save from the days before them; the player noted "45 won, 0 lost". [Raids after](2026-12-28-raids-after.md) set nine pages against 48 other fights each, and they agreed. So the page keeps its word: it promised no dead, and there were none.

### What the peace is worth

Eight halls of peril 2 to 4, Years 3 to 9, from the last sweep (run 52756220690). **Their script sends no raids**, so this is what a hall meets that buys no peace: 1.7 goblin raids a year, and 0.32 ± 0.08 dead a raid; four raids in five kill nobody.

Raids in the year, reckoned from the schedule (18 § Schedule):

| Schedule | no camp taken | the first camp in the year taken | two, the first year | a camp every year | two every year | a camp every year, peace of one season |
|---|---|---|---|---|---|---|
| peril 3 | 1.3 | 1.0 | 1.0 | 1.0 | 1.2 | 1.3 |
| peril 4 | 1.7 to 1.8 | 1.3 | 1.0 | 1.3 | 1.6 | 1.7 |

At most 0.7 raids less in the best year, which is 0.2 dead. A raid is also announced a day ahead and leaves its iron at the gate. Sieges, ambushes, thieves and bandits come as ever, and they did in the play-test. What the peace gives is a season one can plan in.

Sensible raids do cost, but not at the place: [3.6 ± 1.4 more dead in four years](2026-12-26-raids-over-years.md), half a dwarf of them there, the rest of fevers and at home, and the hall ends no richer.

### The choices

Nine of ours, 40 fights a case: won, and dead or taken on average.

| Choice | 9 in steel, skill 10: camp of 14 | the same: hold of 31 | 9 in iron, skill 8: camp of 14 | the same: hold of 31 | What it does |
|---|---|---|---|---|---|
| **1. Leave it (my pick)** | 40, 0.1 | 40, 0.2 | 39, 1.0 | 20, 1.2 | |
| 2. Arms by the hall's peril, not the place's, where that is higher | 38, 1.1 | 16, 1.7 | 19, 1.9 | 0, 2.1 | The sharpest. The easy places of a strong hall are gone, and with them most raids of a middling squad |
| 3. A quarter more goblins | 40, 0.3 | 40, 0.2 | 38, 0.9 | 5, 1.9 | Hardly felt by good soldiers; shuts holds to iron |
| 4. A peace of one season for the first camp, none after | as 1 | as 1 | as 1 | as 1 | 0.1 to 0.4 more raids a year, about 0.1 dead. Nobody would notice but in the date |

**Leave it.** The fight is fair, the page is honest, and the cost is at home: soldiers away, and fevers. A player who trains two squads for three years to skill 12 has earned a camp. What made it dull was that all five targets were weak for them; Year 5 has holds that are not. If raids should bite sooner, choice 2 for camps only is the one that does it, and it needs a sweep with halls that raid.

### All cases

Won of 40, then dead or taken on average (one standard error is 0.1 in most cells, 0.4 at the most).


**Novice (2), in iron**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 1, 1.0 | 35, 3.0 | 9, 2.2 | 40, 2.3 | 31, 2.3 | 40, 2.6 |
| Bone's Tooth: 13, arms 3 | 0, 1.2 | 1, 4.9 | 0, 2.5 | 18, 7.3 | 8, 3.0 | 38, 6.5 |
| Frost's Jaw: 31, arms 2 | 0, 1.2 | 0, 5.1 | 0, 1.9 | 6, 7.7 | 3, 2.9 | 32, 7.2 |
| The iron boar | 9, 0.9 | 40, 1.3 | 24, 1.1 | 40, 1.0 | 37, 0.8 | 40, 1.7 |
| The black hounds | 0, 2.6 | 40, 1.2 | 4, 2.8 | 40, 1.3 | 22, 3.1 | 40, 1.7 |
| A full camp: 17, arms 3 | 0, 1.1 | 0, 5.2 | 0, 2.3 | 4, 7.9 | 0, 3.4 | 26, 9.3 |
| A hold: 42, arms 3 | 0, 1.4 | 0, 5.2 | 0, 2.3 | 0, 8.0 | 0, 3.2 | 0, 10.9 |
| The largest hold: 47, arms 3 | 0, 1.3 | 0, 5.2 | 0, 2.4 | 0, 8.1 | 0, 3.6 | 0, 11.1 |

**Novice (2), in steel**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 7, 0.9 | 40, 1.6 | 30, 1.4 | 40, 1.6 | 40, 0.9 | 40, 2.0 |
| Bone's Tooth: 13, arms 3 | 2, 1.2 | 10, 4.9 | 3, 2.0 | 37, 4.9 | 16, 2.7 | 40, 3.8 |
| Frost's Jaw: 31, arms 2 | 0, 1.1 | 5, 5.0 | 2, 2.1 | 28, 5.2 | 25, 1.8 | 40, 3.9 |
| The iron boar | 33, 0.4 | 40, 1.3 | 39, 0.5 | 40, 0.9 | 40, 0.2 | 40, 1.7 |
| The black hounds | 4, 1.6 | 40, 1.1 | 26, 1.9 | 40, 0.9 | 37, 2.0 | 40, 1.5 |
| A full camp: 17, arms 3 | 0, 1.4 | 1, 4.9 | 0, 2.2 | 23, 6.9 | 4, 3.3 | 38, 5.0 |
| A hold: 42, arms 3 | 0, 1.1 | 0, 5.0 | 0, 2.0 | 0, 7.9 | 0, 3.2 | 0, 11.0 |
| The largest hold: 47, arms 3 | 0, 1.4 | 0, 5.2 | 0, 2.0 | 0, 8.0 | 0, 3.5 | 0, 11.2 |

**Skill 5, in iron**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 9, 1.2 | 40, 1.6 | 36, 1.2 | 40, 1.4 | 40, 1.2 | 40, 1.8 |
| Bone's Tooth: 13, arms 3 | 0, 1.3 | 11, 4.7 | 5, 2.3 | 37, 4.5 | 27, 2.5 | 40, 3.8 |
| Frost's Jaw: 31, arms 2 | 0, 0.9 | 4, 4.8 | 1, 2.0 | 33, 5.0 | 21, 1.7 | 40, 4.0 |
| The iron boar | 21, 0.7 | 40, 0.9 | 34, 0.6 | 40, 0.8 | 38, 0.5 | 40, 1.4 |
| The black hounds | 21, 1.1 | 40, 1.1 | 40, 1.3 | 40, 1.1 | 40, 1.0 | 40, 1.1 |
| A full camp: 17, arms 3 | 0, 1.1 | 1, 5.0 | 2, 2.3 | 23, 6.8 | 6, 3.0 | 40, 4.5 |
| A hold: 42, arms 3 | 0, 1.1 | 0, 5.1 | 0, 1.9 | 0, 8.0 | 0, 3.2 | 0, 11.1 |
| The largest hold: 47, arms 3 | 0, 1.3 | 0, 5.1 | 0, 2.2 | 0, 8.0 | 0, 3.6 | 0, 11.1 |

**Skill 5, in steel**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 19, 0.9 | 40, 1.1 | 39, 0.8 | 40, 1.0 | 40, 0.6 | 40, 1.1 |
| Bone's Tooth: 13, arms 3 | 9, 1.1 | 29, 3.4 | 19, 2.1 | 40, 2.3 | 38, 1.9 | 40, 2.4 |
| Frost's Jaw: 31, arms 2 | 2, 0.8 | 23, 3.9 | 24, 1.1 | 39, 2.4 | 39, 0.6 | 40, 2.4 |
| The iron boar | 33, 0.2 | 40, 0.9 | 40, 0.2 | 40, 0.8 | 40, 0.1 | 40, 1.4 |
| The black hounds | 35, 0.6 | 40, 0.9 | 39, 0.7 | 40, 0.7 | 40, 0.3 | 40, 0.8 |
| A full camp: 17, arms 3 | 0, 1.2 | 14, 4.5 | 9, 2.0 | 38, 4.0 | 28, 2.3 | 40, 2.8 |
| A hold: 42, arms 3 | 0, 1.1 | 0, 5.1 | 0, 1.8 | 0, 8.0 | 0, 3.0 | 2, 10.9 |
| The largest hold: 47, arms 3 | 0, 1.3 | 0, 5.0 | 0, 1.9 | 0, 8.1 | 0, 3.0 | 0, 11.0 |

**Skilled (8), in iron**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 27, 1.0 | 40, 0.9 | 39, 1.0 | 40, 0.9 | 40, 0.8 | 40, 1.3 |
| Bone's Tooth: 13, arms 3 | 6, 1.2 | 34, 3.2 | 16, 1.8 | 40, 2.6 | 34, 2.0 | 40, 2.1 |
| Frost's Jaw: 31, arms 2 | 1, 0.9 | 22, 3.8 | 20, 1.2 | 40, 3.2 | 37, 0.7 | 40, 2.5 |
| The iron boar | 25, 0.4 | 40, 0.6 | 36, 0.3 | 40, 0.5 | 40, 0.1 | 40, 0.6 |
| The black hounds | 38, 0.6 | 40, 0.8 | 40, 0.7 | 40, 0.7 | 40, 0.6 | 40, 0.7 |
| A full camp: 17, arms 3 | 2, 1.1 | 12, 4.2 | 8, 2.1 | 39, 3.5 | 30, 2.5 | 40, 2.8 |
| A hold: 42, arms 3 | 0, 1.4 | 0, 5.0 | 0, 2.1 | 0, 8.2 | 0, 3.4 | 1, 11.1 |
| The largest hold: 47, arms 3 | 0, 1.4 | 0, 5.1 | 0, 2.2 | 0, 8.1 | 0, 3.3 | 0, 11.1 |

**Skilled (8), in steel**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 34, 0.4 | 40, 0.6 | 40, 0.5 | 40, 0.6 | 40, 0.2 | 40, 1.1 |
| Bone's Tooth: 13, arms 3 | 15, 1.2 | 40, 1.7 | 35, 1.2 | 40, 1.6 | 40, 1.2 | 40, 1.5 |
| Frost's Jaw: 31, arms 2 | 10, 1.0 | 37, 1.9 | 39, 0.6 | 40, 1.5 | 40, 0.4 | 40, 1.4 |
| The iron boar | 40, 0.1 | 40, 0.5 | 40, 0.1 | 40, 0.5 | 40, 0.1 | 40, 0.5 |
| The black hounds | 39, 0.2 | 40, 0.5 | 40, 0.2 | 40, 0.4 | 40, 0.1 | 40, 0.5 |
| A full camp: 17, arms 3 | 7, 1.3 | 25, 3.2 | 28, 1.8 | 40, 1.9 | 37, 1.9 | 40, 1.7 |
| A hold: 42, arms 3 | 0, 1.1 | 0, 5.1 | 0, 1.9 | 6, 7.8 | 8, 2.9 | 15, 9.8 |
| The largest hold: 47, arms 3 | 0, 1.5 | 0, 5.1 | 0, 2.1 | 0, 8.1 | 1, 3.1 | 2, 10.8 |

**Skill 10, in iron**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 37, 0.7 | 40, 0.7 | 39, 0.7 | 40, 0.6 | 40, 0.4 | 40, 0.7 |
| Bone's Tooth: 13, arms 3 | 13, 1.1 | 39, 2.0 | 35, 1.4 | 40, 1.9 | 40, 1.1 | 40, 1.6 |
| Frost's Jaw: 31, arms 2 | 5, 0.9 | 34, 2.7 | 36, 0.4 | 40, 2.1 | 40, 0.3 | 40, 1.6 |
| The iron boar | 34, 0.1 | 40, 0.4 | 38, 0.1 | 40, 0.1 | 40, 0.1 | 40, 0.3 |
| The black hounds | 40, 0.3 | 40, 0.6 | 40, 0.4 | 40, 0.5 | 40, 0.1 | 40, 0.5 |
| A full camp: 17, arms 3 | 4, 1.3 | 27, 3.6 | 22, 2.0 | 40, 2.5 | 37, 2.1 | 40, 1.7 |
| A hold: 42, arms 3 | 0, 1.1 | 0, 5.1 | 0, 2.0 | 0, 8.2 | 2, 3.2 | 4, 10.9 |
| The largest hold: 47, arms 3 | 0, 1.5 | 0, 5.1 | 0, 2.2 | 0, 8.1 | 1, 3.3 | 0, 11.1 |

**Skill 10, in steel**

| Place | 6 abroad | 6 at home | 9 abroad | 9 at home | 12 abroad | 12 at home |
|---|---|---|---|---|---|---|
| Dun's Thumb: 14, arms 2 | 38, 0.4 | 40, 0.3 | 40, 0.1 | 40, 0.3 | 40, 0.1 | 40, 0.4 |
| Bone's Tooth: 13, arms 3 | 32, 1.1 | 40, 1.3 | 39, 1.0 | 40, 1.1 | 40, 0.7 | 40, 1.1 |
| Frost's Jaw: 31, arms 2 | 31, 0.4 | 39, 1.2 | 40, 0.2 | 40, 1.0 | 40, 0.3 | 40, 0.9 |
| The iron boar | 39, 0.0 | 40, 0.3 | 40, 0.0 | 40, 0.1 | 40, 0.0 | 40, 0.2 |
| The black hounds | 40, 0.1 | 40, 0.3 | 40, 0.1 | 40, 0.2 | 40, 0.1 | 40, 0.3 |
| A full camp: 17, arms 3 | 18, 1.1 | 38, 2.0 | 37, 1.3 | 40, 1.5 | 40, 1.1 | 40, 1.1 |
| A hold: 42, arms 3 | 0, 1.4 | 0, 5.1 | 5, 1.9 | 16, 7.4 | 25, 2.3 | 30, 7.6 |
| The largest hold: 47, arms 3 | 0, 1.2 | 0, 5.0 | 1, 2.2 | 7, 7.8 | 14, 2.6 | 16, 9.4 |

With the gate open and the squads on hold inside it, home is easier still (Skilled and 10 only): nine Skilled in iron lose 2.1 to the camp of 13 (2.6 before the shut gate) and 1.1 to the hold of 31 (3.2).

## 2. Thieves

`test/perf/thief_walk_probe.test.ts` on the play-test's saves: where the thief goes, and who is near.

**The six thefts.** Played on from the saves before them, seven thieves came and six got away: with a warhammer, an axe (the play-test lost a sword), rings twice, a mail shirt and cut gems. Every one of these lay under the open sky: three on the depot, three where somebody had fallen. No thief set foot in the hall. In four of the six, soldiers on duty stood 1 to 6 tiles off, behind rock or a level lower: near enough, with no line of sight. In the two of the rings no soldier was near.

**A thief a night for 20 nights, from five saves:**

| What the thief wanted lay | Thieves | Got away with it | Seen |
|---|---|---|---|
| under the sky (58 on the depot) | 102 | 77 | 30 |
| inside (all outside was forbidden each evening) | 98 | 1 | 97, nearly all in the doorway |

These are five halls and not 200 thieves: the same squads stand at the same door each night.

**So it goes by the rules.** 18 § Party AI: a thief takes the dearest thing it can reach, "preferring outdoors". 18 § Stealth: a dwarf sees it within 6 tiles, on a line. The door guard works. Nobody was asleep and no rule failed.

**Why so much lay outside:** the three large stockpiles were full, 129 tiles of 129, so what raids brought home stayed on the depot. Rings worth 1,200 ☼ lay there in the winters of both years.

**What the game says is not the whole of it.** "It wants the dearest thing it can carry" (Threats), and the tip after the first theft names dwarves, dogs and a locked door. A locked door does nothing for a thing on the depot.

| Choice | What it does |
|---|---|
| **1. Say it in two lines (my pick)** | The tip: "Thieves take what lies outside first: on the depot, or where somebody fell. Bring it in, or keep a war dog by it. A dwarf sees a thief only 6 tiles off." The Threats page: "It wants the dearest thing that lies outside, and comes in only if nothing does." Filed: [thieves take what lies outside](../../docs/archive/tasks/T-1915-thieves-take-what-lies-outside.md) |
| 2. Soldiers on duty see 9 tiles | Would not help: in 2 of 77 thefts did a soldier within 9 tiles have a line to the thief |
| 3. Thieves want the dearest thing wherever it lies | Nearly all would be caught at a guarded door. The end of the funny lines |
| 4. Leave it | The player goes on guarding the wrong place |

## 3. The caravan

`three-years-p2-2`, shift 100, played again (run 53045143967).

| Day | What | The stay's clock |
|---|---|---|
| 240 | The Mountainhome's caravan unloads, 22 of 22 | runs, one day |
| 241 to 249 | a siege of 32 is warned of, comes, and leaves | stands |
| 249 to 252 | they trade on the first day | runs |
| 252 to 256 | an iron boar | stands |
| 256 to 257 | | runs |
| 257 to 260 | a raid of 20, and five bandits | stands |
| 260 to 261 | they pack and leave, nobody lost | runs out: 5 days in all |

20 § Movement, step 4: a stay does not run down while raiders or a great beast are warned of or here. That is meant, so that a raid does not cost the player the caravan. The way was open, nobody was hurt, no goods held it.

**What was wrong:**

- The watch over the long halls calls a caravan stuck after 20 days, whatever happened. It now leaves out the days the stay was held.
- **The trade screen counted days that did not pass:** "Leaving in 5 days" from day 241 to 249, "Leaving in 2 days" for four days, and "Leaving tomorrow" for the last three. It now says "Stays until the danger is over" for as long as the danger lasts.

**What a player can do:** trade, all the time it is there, if the way to the depot is safe. Nothing need be done to let it go. Another people's caravan waits at the edge meanwhile (20 § Data).

## Not checked

- The play-test's own soldiers against the same goblins at home. The yard has evenly trained squads, and no traps, medic or second squad.
- Raids by stealth, and with hands along; the maiming that comes later of a fever.
- The black hounds as at the lair: there are two there, and one comes to the hall, so their row flatters home.
- The choices for raids over the years: only the single fight was measured.
- The other halls' thieves: five saves of one hall.
