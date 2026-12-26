# How many may strike from one tile, and a squad on hold that goes to the rescue

**Questions.** In play-test 43's siege 33 goblins struck from one tile of a gateway (T-1630). Crowding slows a blow to half its pace at most, so beyond six on a tile each one more comes free. What does a cap on who may strike from one tile do, the same for both sides, to a squad on hold and on pursue? And is there a plain rule by which a squad on hold does not stand by while the hall is killed a few tiles away (T-1660)?

## Answer

- **Four of one side strike from one tile, the rest wait (T-1630).** A narrow gate is worth building now: behind a gate that a siege breaks in, sixteen in steel on hold lose 3.2 in place of 7.0 of the 26 in the yard, and twelve lose 9 in place of all 22. In play-test 43's hall with its gate open 45 of 57 live in place of 35 on hold, and 45 in place of 27 on pursue.
- **Raids are not harmless.** Three spearmen still die to the last, and an undefended hall loses the same. Twelve in steel at skill 10 behind a gate still all fall to a siege at peril 4. With the cap alone a raid in the open was easier as well, 5.4 dead in place of 8.7; since T-1678 it is not ([below](#those-behind-go-round-t-1678)).
- **Six in place of four** does nearly the same. Four is the easier to say.
- **To the rescue (T-1660).** A squad on hold with nobody at its posts goes to a foe who attacks one of the hall within 12 tiles, and back. In the siege that came in by a tunnel 14.3 of 57 live in place of 7.5, and nothing in the arena is worse for it.
- **Pursue is still the better order once a siege is in the hall:** 24.4 live. Behind a gate hold is far better, by 13 or 14 of the yard's dwarves.

## Expected, written before the first figure

- **Behind the gate, siege, hold.** The squad stands on three tiles about the breach and the siege in one. A cap of four halves what comes out of the gate or more: 2 to 4 fewer dead of 7. A cap of six does little less.
- **Pursue in the same siege.** The squad crowds the gate tile itself, so the cap binds it as well. No gain, or a loss.
- **Mouth, raid at peril 4.** On hold a small gain (0 to 1), on pursue a loss (0 to 1), as soldiers there stand more to a tile than raiders do.
- **Just inside an open doorway.** A gain of 2 or more at peril 4 in iron.
- **Play-test 43's hall.** Fewer dead with the gate open, no difference with the tunnel.

**How that turned out.** Right about hold behind the gate, and about the gate open in play-test 43's hall. Wrong about pursue, which gains as much as hold nearly everywhere, and about the tunnel, where the cap helps too: the siege crowds more to a tile than the hall does on either order.

## How it was measured

`hold_or_pursue_arena` (60 paired seeds a case; a raid at peril 4 is 27 raiders, the siege at peril 2 is 42), `t1626_own_arrows_arena` for open ground and a room (100 fights), and a new `siege_replay.test.ts`, which plays a save over with the `hearth` alert three ticks later in each play. Each rule has a switch in the case's name: `-cap0`, `-cap6`, `-help0`. Differences are paired, with a 95% interval.

## The front of a tile: dwarves dead

| Where, and who comes | Army | Order | No cap | Four | Difference | Six |
|---|---|---|---|---|---|---|
| Behind the gate, siege, peril 2 | sixteen steel, skill 16 | hold | 6.95 | **3.22** | −3.7 ± 0.7 | 3.52 |
| | | pursue | 19.78 | **16.02** | −3.8 ± 1.2 | 15.80 |
| | twelve steel | hold | 21.98 | **9.02** | −13.0 ± 1.5 | |
| | | pursue | 22.00 | 21.88 | −0.1 ± 0.2 | |
| Behind the gate, siege, peril 4 | twelve steel | hold | 22.00 | 21.78 | −0.2 ± 0.4 | |
| | with four marksdwarves | hold | 4.13 | **1.83** | −2.3 ± 1.5 | |
| | | pursue | 4.60 | **3.23** | −1.4 ± 1.1 | |
| Mouth, raid, peril 4 | twelve steel | hold | 3.60 | **2.53** | −1.1 ± 0.5 | 2.47 |
| | | pursue | 3.85 | **1.98** | −1.9 ± 0.5 | 2.45 |
| | twelve iron | hold | 8.65 | **4.88** | −3.8 ± 0.8 | 5.53 |
| | | pursue | 7.40 | **3.52** | −3.9 ± 0.8 | 4.15 |
| Just inside a doorway, raid, peril 4 | twelve steel | hold | 5.68 | **4.28** | −1.4 ± 1.0 | 4.28 |
| | | pursue | 6.13 | **2.68** | −3.5 ± 1.3 | 3.22 |
| | twelve iron | hold | 17.57 | **9.22** | −8.4 ± 1.8 | 9.17 |
| | | pursue | 12.45 | **4.38** | −8.1 ± 1.7 | 6.00 |
| Mouth, raid, peril 2 | twelve iron or steel | either | 0.5 to 1.1 | 0.4 to 0.9 | none shown | |
| Mouth, raid, peril 2 and 4 | three spears | either | 3.00 | 2.9 to 3.0 | −0.1 at most | |
| Open ground, raid, peril 2 | eight iron, eight crossbows | pursue | 8.70 | **5.40** | −3.3 ± 0.6 | |
| A room, raid, peril 2 | the same | pursue | 11.83 | **6.93** | −4.9 ± 0.5 | |

Play-test 43's hall, dwarves alive of 57 (12 plays):

| Siege | Order | No cap | Four | Difference |
|---|---|---|---|---|
| The gate open (`A06`) | hold | 34.5 | **44.6** | +10.1 ± 7.9 |
| | pursue | 26.9 | **45.1** | +18.2 ± 9.6 |
| By the tunnel (`A05`) | hold | 3.2 | **11.7** | +8.5 ± 6.7 |
| | pursue | 11.8 | **20.4** | +8.6 ± 8.2 |

- A siege still puts 24 to 39 on one tile. Four of them strike, and at half pace, since crowding is as it was. Those behind did not look for a way round when this was measured (they do now, below).
- The great beasts are as they were, to the last figure (hill giant, old root, rime wyrm; a squad sent out and one on hold at the gate, 30 trials each).

## To the rescue

Dwarves alive of 57, with the cap in, on hold unless said:

| Siege | Without the rule | 12 tiles | Difference | Pursue |
|---|---|---|---|---|
| By the tunnel, alert at once (45 plays) | 7.5 ± 2.5 | **14.3 ± 2.6** | +6.8 ± 3.4 | 24.4 ± 2.6 |
| By the tunnel, alert late (16 plays) | 32.8 ± 9.3 | **43.1 ± 3.7** | +10.3 ± 9.1 | |
| The gate open (30 plays) | 47.5 ± 3.7 | 47.8 ± 3.3 | +0.3 ± 0.8 | 46.0 ± 1.6 |

A reach of 20 or 40 tiles did no better than 12 (41.1 and 40.9 against 43.1, alert late). In the arena, ten cases at the mouth, inside the doorway and behind the gate, nine play out the same to the last figure and one differs by 0.07: a foe is at the posts there, and then nobody leaves.

**Tried and dropped: help for a soldier attacked elsewhere as well.** In the tunnel siege it adds nothing that shows (15.6 alive, +1.3 ± 5.1 on the rule above, 45 plays). In the arena it draws one squad to the other's fight and out of its posts, which is pursue by another name: behind the gate 15.0 dead in place of 3.3 (sixteen in steel) and 21.9 in place of 7.7 (twelve), at the mouth at peril 4 1.5 more in steel and 1.8 more in iron.

So hold still loses about ten more than pursue in the tunnel siege (−10.1 ± 3.9 alive). The rule narrows the gap from 17. What is left lies in what hold is: soldiers who wait for the foe to come to a post, in a hall that he is already inside.

## Hold or pursue, with both rules in

Dwarves dead, seeds 9000 to 9059:

| Post | Who comes | Army | Hold | Pursue | Pursue less hold |
|---|---|---|---|---|---|
| Behind the gate | siege, peril 2 | sixteen steel | **3.28** | 16.22 | +12.9 ± 1.0 |
| | siege, peril 2 | twelve steel | **7.67** | 21.93 | +14.2 ± 1.1 |
| | siege, peril 4 | twelve steel, four marks | **0.67** | 4.18 | +3.5 ± 2.0 |
| Mouth | raid, peril 4 | steel | 2.63 | **2.07** | −0.6 ± 0.5 |
| | raid, peril 4 | iron | 4.83 | **3.40** | −1.4 ± 0.7 |
| Inside a doorway | raid, peril 4 | steel | 4.87 | **2.32** | −2.6 ± 0.9 |
| | raid, peril 4 | iron | 8.40 | **3.85** | −4.6 ± 1.0 |
| | raid, peril 2 | iron | 2.28 | **1.53** | −0.8 ± 0.4 |

So the panel's words are right: hold for a gate, pursue for the rest.

## Those behind go round (T-1678)

The rule as a player reads it: **four strike from one tile; the rest go round to a free side of their foe if there is a way, and there is none past whoever holds a gate.**

**Answer.** Open ground is as hard as it was before the cap, and a gate behind which a squad holds is as good as with it. A squad posted in the mouth of a gatehouse, with raiders before it on open ground, or just inside an open doorway, pays for part of it: on hold at peril 4 it is still no worse off than before the cap, and in the mouth at perils 1 and 2 a little worse off.

Dwarves dead, 60 paired seeds a row (hold and pursue as ordered; the seeds of the open ground and the room are their own). The last column is the difference the going round makes.

| Where, and who comes | Army | Order | No cap | Four | Four, and round | Round, less four |
|---|---|---|---|---|---|---|
| Open ground, raid, peril 1 | eight iron, eight crossbows | pursue | 1.88 | 1.82 | **2.40** |+0.6 ± 0.3 |
| peril 2 | | pursue | 9.40 | 5.43 | **10.23** |+4.8 ± 0.8 |
| peril 4 | | pursue | 16.00 | 14.70 | **16.00** |+1.3 ± 0.6 |
| A room, raid, peril 1 | the same | pursue | 2.07 | 1.80 | **2.43** |+0.6 ± 0.4 |
| peril 2 | | pursue | 12.25 | 6.57 | **10.32** |+3.8 ± 0.7 |
| peril 4 | | pursue | 16.00 | 15.77 | **15.97** |+0.2 ± 0.2 |
| Behind the gate, siege, peril 2 | sixteen steel | hold | 20.23 | 6.47 | **5.80** | −0.7 ± 0.8 |
| | | pursue | 26.00 | 24.93 | **25.07** | +0.1 ± 0.2 |
| | twelve steel | hold | 22.00 | 7.67 | **7.57** | −0.1 ± 1.5 |
| | | pursue | 22.00 | 21.93 | **21.93** | 0 |
| Mouth, raid, peril 1 | twelve iron | hold | 0.05 | 0.13 | **0.35** | +0.2 ± 0.1 |
| | | pursue | 0.22 | 0.23 | **0.15** | −0.1 ± 0.1 |
| peril 2 | twelve iron | hold | 0.93 | 0.85 | **1.60** | +0.8 ± 0.3 |
| | | pursue | 1.03 | 0.95 | **1.38** | +0.4 ± 0.3 |
| peril 4 | twelve steel | hold | 3.68 | 2.63 | **3.25** | +0.6 ± 0.5 |
| | | pursue | 4.02 | 2.07 | **4.83** | +2.8 ± 0.7 |
| | twelve iron | hold | 8.63 | 4.83 | **6.40** | +1.6 ± 0.7 |
| | | pursue | 7.70 | 3.40 | **9.73** | +6.3 ± 0.7 |
| Just inside a doorway, raid, peril 1 | twelve iron | hold | 0.33 | 0.52 | **0.53** | 0.0 ± 0.2 |
| | | pursue | 0.22 | 0.25 | **0.42** | +0.2 ± 0.2 |
| peril 2 | twelve iron | hold | 2.07 | 2.28 | **1.98** | −0.3 ± 0.4 |
| | | pursue | 1.95 | 1.53 | **1.65** | +0.1 ± 0.3 |
| peril 4 | twelve steel | hold | 6.53 | 4.87 | **5.45** | +0.6 ± 1.0 |
| | | pursue | 5.20 | 2.32 | **3.32** | +1.0 ± 0.6 |
| | twelve iron | hold | 16.20 | 8.40 | **10.37** | +2.0 ± 1.4 |
| | | pursue | 12.08 | 3.85 | **6.98** | +3.1 ± 1.3 |

- **Hold is now the better order in the mouth of a gate as well** (peril 4: 3.25 against 4.83 in steel, 6.40 against 9.73 in iron). A squad on pursue goes out and is surrounded. Inside an open doorway pursue is still better.
- **The columns are not quite one build.** The columns "no cap" and "four" were played with the squad's old closing up, the last with the new one below. The siege rows of the tables above come from other builds, so read each table by itself.

Play-test 43's hall, dwarves alive of 57 (12 plays; the intervals are 3 to 9 wide, so no difference between the last two columns shows):

| Siege | Order | No cap | Four | Four, and round |
|---|---|---|---|---|
| The gate open | hold | 43.0 | 46.0 | **44.8** |
| | pursue | 26.9 | 45.1 | **44.9** |
| By the tunnel | hold | 9.6 | 10.2 | **6.9** |
| | pursue | 11.8 | 20.4 | **22.3** |

**What it took to keep the gate.** Going round by itself opened every gate: raiders walked past the soldiers through the doorway and struck from behind. Three things closed it again.

1. Nobody goes over a tile that lies between a foe and a wall. (Just inside a doorway, peril 2, hold: 6.30 dead without this, 2.02 with it.)
2. Nobody goes through a line of foes with gaps of one tile. (Behind the gate, siege, hold: 9.37 to 5.80 in steel sixteen, 11.83 to 7.57 in twelve.)
3. A squad on hold closes up on a foe only from its own posts, four to a tile. Before, it stepped out of the gatehouse to meet him, and with raiders going round it was surrounded there. (Mouth, peril 4, hold: 7.17 dead before, 3.28 after, in steel.)

**Tried and dropped.** Ways of 4 and 14 steps in place of 8: nearly alike. Going round to a tile with fewer than two or three of its side, in place of four: no clear gain (open ground at peril 2: 8.70 and 8.87). Closing up only on the near side of the foe: no effect. Closing up on posts with no limit to a tile: 11.27 dead at the mouth, twelve on one tile.

**Cost.** Sixty fighters, milliseconds a tick, without and with the rule: on open ground 0.72 and 0.91, at a held doorway with 43 raiders looking for a way every tick 1.02 and 1.15.

**A first cave** (a first look, 12 storms; five green dwarves in leather with a medic, against crawlers): at strength 5 won 7, 7 and 7 of 12 with no cap, with the cap, and with both; at strength 7 won 0, 1 and 0. Neither rule is what makes a first cave hard. The full tables are T-1654's.

Runs: 51857983575, 51857986328, 51860558872 (open ground, room, other steps and room), 51860556448 (gates, no cap and cap), 51862324334 to 51866272482 (closing up), 51868763829 and 51868766397 (the finished rule), 51870834432 (cost), 51860564072 and 51860561598 (replays, no cap and cap), 51870829042 and 51870831903 (replays, the finished rule).

## Not looked at


- Animals in packs, the Deep, and caravans, whose numbers on one tile the cap binds as well.
- No three-year sweep yet (T-1654's branch does it): what the cap and going round do to a fortress's years is not known.

Runs: 51825909851, 51825912953, 51825916043, 51825919260, 51825922443, 51825925912 (the cap, `00ab8be5b`); 51828973711, 51828977229, 51828980015, 51828982688, 51828985499, 51828988316, 51828991460 (weak armies, open ground); 51829036979 and 51829039762 (beasts, with and without the cap); 51825929084, 51825932636, 51825935573, 51825938473 (replays of the cap). The rescue: four replays from 51829877490 on, then 51840859009 to 51840871303 (replays) and 51840874637 to 51840886872 (arena), and 51847113886 to 51847123188 (the wider rule). The saves are play-test 43's `A05-siege-warned` and `A06-gate-open`.
