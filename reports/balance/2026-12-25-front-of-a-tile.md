# How many may strike from one tile, and a squad on hold that goes to the rescue

**Questions.** In play-test 43's siege 33 goblins struck from one tile of a gateway (T-1630). Crowding slows a blow to half its pace at most, so beyond six on a tile each one more comes free. What does a cap on who may strike from one tile do, the same for both sides, to a squad on hold and on pursue? And is there a plain rule by which a squad on hold does not stand by while the hall is killed a few tiles away (T-1660)?

## Answer

- **Four of one side strike from one tile, the rest wait (T-1630).** A narrow gate is worth building now: behind a gate that a siege breaks in, sixteen in steel on hold lose 3.2 in place of 7.0 of the 26 in the yard, and twelve lose 9 in place of all 22. In play-test 43's hall with its gate open 45 of 57 live in place of 35 on hold, and 45 in place of 27 on pursue.
- **Raids are not harmless.** Three spearmen still die to the last, and an undefended hall loses the same. Twelve in steel at skill 10 behind a gate still all fall to a siege at peril 4. But a raid in the open is easier as well: 5.4 dead in place of 8.7.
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

- A siege still puts 24 to 39 on one tile. Four of them strike, and at half pace, since crowding is as it was. Those behind do not look for a way round.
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

## Not looked at

- Those who stand behind the front walking round to a free side of their foe: in the open that would give back some of what the cap takes from a raid, and at a gate nothing ([T-NEW](../../docs/work/T-1678-behind-the-front-goes-round.md)).
- Animals in packs, the Deep, and caravans, whose numbers on one tile the cap binds as well.
- No three-year sweep. Raids kill fewer, so a fortress's years are easier by some amount that is not known.

Runs: 51825909851, 51825912953, 51825916043, 51825919260, 51825922443, 51825925912 (the cap, `00ab8be5b`); 51828973711, 51828977229, 51828980015, 51828982688, 51828985499, 51828988316, 51828991460 (weak armies, open ground); 51829036979 and 51829039762 (beasts, with and without the cap); 51825929084, 51825932636, 51825935573, 51825938473 (replays of the cap). The rescue: four replays from 51829877490 on, then 51840859009 to 51840871303 (replays) and 51840874637 to 51840886872 (arena), and 51847113886 to 51847123188 (the wider rule). The saves are play-test 43's `A05-siege-warned` and `A06-gate-open`.
