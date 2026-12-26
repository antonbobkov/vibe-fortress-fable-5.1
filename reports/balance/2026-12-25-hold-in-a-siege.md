# Hold or pursue behind a gate, in a doorway and in steel

**Question.** What the report on [the mouth of a gatehouse](2026-12-25-hold-or-pursue.md) did not look at: a siege with its ram and the squad's post just behind the gate; a doorway one tile wide; two squads on one post against one squad of twelve; steel at peril 4. And whether two things left alone there cost lives: two squads that close up on one foe do not count each other, and a soldier in Dread with nowhere to run stands and is struck.

## Answer

- **Behind the gate the mend of the morning did harm.** When the ram broke the gate, closing up and the posts themselves drew the squad into the breach: ten or eleven soldiers on the gate's one tile, facing the whole siege. Sixteen in steel lost 19 of the 26 dwarves in the yard, as on pursue, against 8 without closing up. Mended by a rule: to a squad on hold a door that was broken in still counts as a door. It loses 7.3 now.
- **An open doorway one tile wide.** Closing up is worth 2 to 9 dead there with the post just inside. In iron at peril 4 with the post just inside, hold is worse than pursue by 3 to 6. Otherwise the two are alike, within what these trials show. Nothing was changed for it.
- **Two squads of six on one post fight about as well as one of twelve**, a little better at peril 2 and a little worse at peril 4, in steel. Counting each other changed neither the crowding nor the dead. Not built.
- **Steel at peril 4** at the mouth: hold was the worse order by 0.8 ± 0.6 on a hundred seeds. With the mend for Dread the two were level, and so they are again after a fault of the day's merges was mended, by which hold was better by 1.9 ± 0.7 for some hours.
- **Dread did cost lives.** A soldier in Dread with nowhere to run now strikes the foe beside him. That saves about 0.7 of twelve in steel and 0.6 in iron at peril 4 (1.3 and 0.2 on the merged base), and nothing at peril 2.
- **It does not mend a real siege that comes in elsewhere.** Play-test 43's siege, replayed 30 times on hold, kills nearly everybody with the rules or without. See the end.

## Expected, written before the first figure (2026-12-25)

One seed had been played to try the arena, on two or three cases each. It showed that twelve in iron lose everybody to a siege once the gate is down, so steel was added to the siege cases.

- **Behind the gate, siege.** Iron dies whole on either order. In steel hold is the better order, by one to three dead at peril 2, since the breach lets the siege in one or two at a time and pursue goes out to meet it. Closing up matters less than at the mouth: three of the six posts touch the gate already. I expect it to save up to one.
- **Doorway, raid.** Inside it hold beats pursue by one or two dead. Closing up makes no difference there, or costs a little by crowding; in the doorway itself, with half the posts outside, it saves one or two.
- **Two squads of six against one of twelve.** One squad loses about half a dwarf less a raid. Counting each other gives two squads about half of that back.
- **Steel at peril 4, at the mouth.** Hold costs about one more than pursue, as in iron.
- **Dread.** At peril 4 striking back saves about 0.3 a raid on hold, less at peril 2, nothing on pursue.

**How that turned out.** Wrong about the siege: closing up cost lives instead of saving some, and hold was no better than pursue until the mend. Wrong about the doorway: hold did not beat pursue, and closing up mattered most just inside it. Wrong about one squad of twelve. Right about steel at the mouth, and about Dread at peril 4, where it was worth twice what I expected.

## How it was measured

`test/perf/hold_or_pursue_arena.test.ts` on GitHub, each seed played in every case against the same party, the dead counted a day after it has gone. New in it: `HOP_POSTS` (`behind` the gate, `inside` an open doorway, in the `doorway`, `mouth`) and `HOP_CASES`, which switch each rule off by name (`hold-breach-bay` is hold as it was this morning). The file's head says how to run it. Differences are paired by seed, with a 95% interval.

The rules were chosen on seeds 100 to 139 and 200 to 239. The tables are on fresh seeds, 60 a case unless said. A squad of twelve is more than the game allows (`SQUAD_MAX_SIZE` is 6) and was made for the comparison only.

## Figures: dwarves dead

"Before" is hold with closing up as merged this morning. The yard holds ten civilians besides the soldiers.

| Case | Before | Now | Pursue | Without closing up | Now less before |
|---|---|---|---|---|---|
| Behind the gate, siege of 42, sixteen in steel, skill 16 | 19.2 | **7.3** | 18.9 | 7.7 | **−11.9 ± 1.1** |
| Behind the gate, siege at peril 4, twelve in steel and four marksdwarves | 3.0 | 3.0 | 5.1 | 3.5 | 0.0 ± 0.4 |
| Mouth, raid at peril 4, steel (160 seeds) | 4.33 | **3.66** | 3.73 | 10.5 (60 seeds) | **−0.67 ± 0.29** |
| Mouth, raid at peril 4, iron (160 seeds) | 8.57 | **7.97** | 7.75 | 12.0 (60 seeds) | **−0.60 ± 0.24** |
| Mouth, raid at peril 2, steel | 0.33 | 0.30 | 0.70 | 3.07 | −0.03 ± 0.09 |
| Mouth, raid at peril 2, iron | 1.22 | 1.08 | 1.08 | 4.97 | −0.13 ± 0.16 |

Loot at the mouth at peril 4 falls by 0.6 ± 0.5 in steel and 3.3 ± 1.1 in iron. In the first row the siege breaks and goes home 1400 ticks sooner, and 16 of it die in place of 21.

Two armies say nothing about the orders: twelve in steel at skill 10 lose everybody to either siege in every trial, and so do sixteen at skill 20 at peril 4. With marksdwarves at the slits the gate fell in one trial of eight at peril 4 and in none at peril 2, so the squad behind it hardly fought.

Open doorway, raids. The figures are hold as it was. No door is broken there, and only 1 or 2 blows a raid fall on a soldier in Dread, so the mends change next to nothing (next table).

| Post, raid | Army | Hold | Pursue | Without closing up | Pursue less hold |
|---|---|---|---|---|---|
| Inside, peril 2 | steel | 1.08 | 1.25 | 2.98 | +0.2 ± 0.2 |
| | iron | 1.73 | 1.63 | 4.67 | −0.1 ± 0.3 |
| Inside, peril 4 | steel | 5.80 | 4.58 | 15.10 | −1.2 ± 1.0 |
| | iron | 16.10 | 10.17 | 20.42 | −5.9 ± 2.0 |
| Doorway, peril 2 | steel | 1.02 | 1.08 | 1.30 | +0.1 ± 0.3 |
| | iron | 2.00 | 2.00 | 2.28 | 0.0 ± 0.4 |
| Doorway, peril 4 | steel | 3.85 | 4.32 | 6.55 | +0.5 ± 1.1 |
| | iron | 11.12 | 11.88 | 13.60 | +0.8 ± 2.2 |

One squad of twelve less two of six, at the mouth, both with the mend for Dread: +0.4 ± 0.2 and 0.0 ± 0.3 at peril 2 (steel, iron), −0.6 ± 0.6 and −0.6 ± 1.1 at peril 4. Counting each other, on 40 seeds: 0.0 and +0.2 at peril 2, +0.6 ± 0.9 and 0.0 ± 0.9 at peril 4, with the same crowd on a tile (150% of a blow's time before and after).

**Again on the finished code**, after the day's other merges, seeds 6000 to 6059, dwarves dead:

| Case | Before | Now | Pursue | Now less before | Pursue less now |
|---|---|---|---|---|---|
| Behind the gate, siege of 42, sixteen in steel | 19.65 | **6.93** | 19.37 | **−12.7 ± 1.0** | +12.4 ± 1.1 |
| Mouth, peril 4, steel | 6.63 | **5.32** | 7.17 | **−1.3 ± 0.6** | +1.9 ± 0.7 |
| Mouth, peril 4, iron | 9.73 | 9.53 | 11.10 | −0.2 ± 0.2 | +1.6 ± 0.6 |
| Inside the doorway, peril 4, steel | 7.42 | 7.42 | 8.57 | 0 | +1.2 ± 1.3 |
| Inside the doorway, peril 4, iron | 16.72 | 16.72 | 13.40 | 0 | −3.3 ± 1.8 |

Both mends hold. In iron the one for Dread is not clear in this set by itself. At the mouth and in the doorway a raid at peril 4 now kills more than it did in the morning, and pursue lost most by it. That was T-1626, by which the raid's archers spared their own front. It is mended since, and hold and pursue are about level again at the mouth ([why raids grew deadlier](2026-12-25-raids-grew-deadlier.md)). The tables above are from the morning's base, so compare within a table, not across.

## Why

- **The breach.** With the gate gone its tile is open ground like any other. It is the station's nearest tile, so it became a post, and each soldier on the way to a foe beyond it stopped there as soon as he could strike. In the fight that was read tick by tick eleven dwarves stood on it, against 27 of the siege and more outside. Kept behind the wall, they stand on three tiles about whoever comes through.
- **Crowding** comes from that, from soldiers who stop on the first tile from which they can strike, and not from squads that do not know of each other. On pursue they crowd more (165% to 190%), and only in steel at peril 2 do they lose more.
- **Dread.** At peril 4, 23 to 49 blows a raid fell on soldiers in Dread at the mouth, where the locked gate is behind them, and they gave none back. They are still struck as fleeing creatures. No number was changed.

## The rules

- 16 § Squads: to a squad on hold a door that was broken in counts as if it still hung there, until a new one does, so no post moves into it (`combat/breach.ts`; saved as `brokenDoors`). A squad on pursue is not touched.
- 16 § Fleeing and morale in combat: a soldier on duty in Dread who has nowhere to run, or has run far enough, strikes the foe at arm's length (`combat/at-bay.ts`).

**Tried and dropped: the same for every gap one tile wide, with a door or without.** In the arena it was better still: just inside an open doorway at peril 4 it saved 3.1 ± 0.9 in steel and 8.5 ± 1.8 in iron. In play-test 43's hall it cost lives: 4.3 left alive of 57 against 10.6, −6.3 ± 5.3 over 30 plays, all of it by the posts. A squad there held the doorway between two rooms, and with the rule it stood inside its room. An arena with one wall does not show that.

## Play-test 43's siege

`A05-siege-warned`: a siege of 64 at peril 4, a rockgnaw that opens a tunnel into the hall behind the gate, five squads. Played with the `hearth` alert given as the siege arrives, 30 plays a case with the alert three ticks later in each, dwarves alive of 57 when the replay ends:

| Hold as it was | With striking back in Dread | With both rules |
|---|---|---|
| 5.0 ± 2.9 | 4.6 ± 2.8 | 3.8 ± 2.8 |

Paired, both rules less neither: −1.2 ± 3.0, no difference that 30 plays can show. On an earlier build of the day hold left 10.6 ± 4.1 and pursue 20.2 ± 6.7. So the play-test is right that hold is the worse order there, and these rules do not change it: the foe is in the hall and at nobody's post. That wants a rule of its own ([T-1660-hold-answers-a-breach](../../docs/archive/tasks/T-1660-hold-answers-a-breach.md)).

## Not looked at

- A wall that is broken, a tunnel, a drawbridge, and a gate more than one tile wide.
- Marksdwarves in the open yard behind a gate, barracks as the post, and a squad on hold with more than one breach.
- Other values of `CLOSE_UP_STEPS`.
- The replay above, the peril-2 cases and the doorway itself on the merged base.

Great beasts at the gate (T-1593's arena, 16 trials a case) lose hold the same as this morning for the giant, the drake and the troll. The rime wyrm kills fewer than then (0.6 and 0.2 against 1.9 and 0.5); the day's change to how a beast that is let be holds back (T-1574) is the likely cause, which was not traced.

Runs: 51773341495, 51773351544, 51773362138, 51773373736, 51776171316, 51776182045, 51780489037, 51780516506, 51780540369, 51789318705, 51789342503, 51789368537, 51789393939 (choosing); 51779291071, 51779302692, 51796027543, 51797965064, 51799383081, 51799768188, 51803506942, 51807736840, 51810396270 (fresh seeds); 51815703968, 51815706924, 51815709663 (the finished code); 51810407990 (great beasts); 51795694891, 51795705230, 51795715289, 51801106788, 51802635673, 51803133815, 51807693723, 51807707130, 51807721086 (play-test 43's siege, branch `t-hold-siege-replay`).
