# Why most dwarves bleed to death

**2026-12-27, branch t-bleeding (T-1815).** 23 halls of the script (115 years) and 44 games out of 22 saves of the play-tests (63 years), every bleeding wound followed from the blow to the dressing or the grave; before and after the mending, on the same halls. The probe: `test/perf/t1771_unmeasured.test.ts` with `bleeding_watch.ts`.

## The answer

1. **Six in ten bleed to death with the foe still beside them.** Nobody can come, and hardly anyone does better there: 95 to 97 in a hundred whose foe never left died, before and after. That is what a lost fight costs, and it stays. From the blow to the death it is some 230 ticks in the middle case, under five hours.
2. **The other four in ten died in the quiet, and up to half of those need not have.** It was not that a medic, cloth or a bed was missing: there was hardly ever no medic or no cloth, and in nine cases of ten somebody set out at once. **He went the wrong way round.** The board sent the medic nearest to the wounded dwarf, down in the mine beside him, up to the store for the cloth and down again: three hundred to six hundred ticks, when the wounded one had two hundred. And the blood ran on under his hands: many died while the bandage was being wound.
3. **What a good hospital would have saved: about one in five** of all who bled to death in the played halls (73 of 378), one in nine in the script's (30 of 279): they lay in the quiet with two hundred ticks or more to live, and a medic, cloth and a way were there. After the mending it is one in fourteen, and one in twelve.

## What was found, and what is mended

| Fault | Mend |
|---|---|
| The nearest to the patient fetches the cloth, however far it lies | Whoever has the shortest way *by the cloth* goes; the wounded one, if his bed lies that way, comes to meet him |
| Blood is lost while the bandage is put on | A hand on the wound: none is lost from the moment somebody kneels there |
| A medic who eats, sleeps, sits, or is about another treatment is passed over; one with the bandage in his hand goes to bed | He is called; and he finishes the bandage first, unless a foe drives him off |
| Driven off by a foe, the bandaging waits a hundred ticks after the foe is gone | Twenty |
| A medic on duty stands by, no foe in sight, and watches him bleed | After twenty ticks he leaves the post for it, and goes back |
| One medic, two wounded: he goes to the first, though the second dies meanwhile | He turns to the one who cannot wait, if the first can |
| The card says "no hospital" while somebody runs with the bandage | "Care: bandaging by Vera Veinaxe." |
| In a cavern kept out of, friends sit a few tiles from one who bleeds | The nearest who can come at her clear of the beast holds the wound; another brings what cloth lies there. The alert and the card name him |

No number of the wounds was changed: how fast they bleed is as it was.

## Before and after

The same halls and the same rules but for the mends (runs 52103625748 and 52112902126). *Quiet*: the foe had gone before the end.

| | Script, before | after | Played halls, before | after |
|---|---|---|---|---|
| Wounded who lay in the quiet, dressed in time | 129 of 243 (53%) | 183 of 261 (70%) | 188 of 351 (54%) | 266 of 375 (71%) |
| of those with 200 ticks or more to live | 80% | 89% | 70% | 90% |
| one serious wound | 80% | 88% | 75% | 91% |
| several serious wounds | 36% | 58% | 23% | 44% |
| a grievous wound | 37% | 58% | 28% | 31% |
| The foe beside him to the end: died | 97% | 97% | 96% | 95% |
| Bled to death, all | 279 | 238 | 378 | 351 |
| Dead by blade or blood, all | 432 | 404 | 490 | 493 |

**Sieges are no easier, and not clearly harder.** The dead within twelve days of a siege's coming: 37 in 36 sieges before, 44 in 35 after (script); 29 in 11 and 30 in 11 (played halls). Raids: 80 in 125 and 97 in 127; 127 in 63 and 181 in 61. The rise is that of a few halls. In the played ones it is 52-p2, of which each of the two games may lose nearly everyone: before 59 and 4, after 30 and 70; without it the played halls lost 427 before and 393 after. Of 23 halls of the script 13 lost fewer than before and 6 more; of the 44 games 18 and 10. Two games of a hall part ways at the first different step, so a difference of this size in so few sieges cannot be told from chance; that a medic called away costs a fight now and then is not ruled out by it.

**The merged code** (run 52119379458: this branch with the two last mends, the one medic for two wounded and the hand in the cavern, and all that had come into the batch by then, but for t-masters) gives the same picture: 186 of 263 dressed in the script's halls and 268 of 380 in the played ones (71% each), 402 and 469 dead by blade or blood, 43 dead in 35 sieges and 30 in 11.

## One of them, seen by hand

Hakon Hawksong, a soldier of play-test 52 (day 245), holds a stair against some twenty goblins, is stabbed twice, fights on for 130 ticks, and the goblins run. He has 61% of his blood. **Before:** Eyvind Ashspark sets out at once and goes seventeen steps for a cloth, while Hakon's card says that there is no hospital. Hakon faints at 40%. Eyvind kneels down at 22%, and Hakon dies under his hands nine ticks later. **After:** Vera Veinaxe has the shorter way by the cloth. She kneels at 27%, and there the blood stays. He is bandaged, and wakes some eight hours later. The card says "Care: bandaging by Vera Veinaxe." all the while.

## What it means for the bandage in the belt

(T-1810, idea 3; the owner's to decide.) Most who bleed to death would not be helped: a foe stands over them, and nobody binds a wound under the axe. It would do its work for those whose cloth is still on the way when they die: of the quiet dead that was 68 of 114 and 123 of 161 before, and is 50 of 78 and 82 of 109 now. That is about one in five of all who bleed to death now, at the very most, since some of them were already out cold. My view, not measured: worth having for those far from the hall and in the caverns, if it costs a cloth each time and closes nothing grievous, so that a medic stays worth having.

## What would be right, written before measuring

A dressing is a cloth or a bandage; a *quiet* wound is one with no foe within ten tiles that could walk to the dwarf.

| | What | Right would be | Found (script; played) | Now |
|---|---|---|---|---|
| 1 | A serious wound (bleeds 3 or 4), quiet, in or near a hall with a medic and a dressing | nineteen in twenty are dressed in time | 80%; 75% | 88%; 91% |
| 2 | A grievous wound or a lost limb (6 or 8), the same | three in four | 37%; 28% | 58%; 31% |
| 3 | A wound with foes about to the end | deadly: more than half die | 97%; 96% die | the same |
| 4 | Wounded in a fight that ends while he still lives | three in four are dressed, if the hall has a medic and a dressing | 53%; 54% | 70%; 71% |
| 5 | Of all who bleed to death, those who lay in quiet long enough for a medic to walk to them, with a medic and a dressing in the hall | at most one in ten | one in nine; one in five | one in twelve; one in fourteen |
| 6 | From the first quiet moment to the moment somebody sets out | an hour (50 ticks), two at night | at once, nine in ten within the hour | the same; the way was the trouble |
| 7 | A hall with no medic, no dressing or no bed | is told so before the first death by it, once and not daily | so it is, but for cloth locked out: told when he bleeds, not before | the same: T-NEW, the cloth behind the door |
| 8 | The dead of a siege | within a tenth of what they were: the mending is for after the fight | 1.0; 2.6 dead a siege | 1.3; 2.7: more than a tenth in the script's halls, too few sieges to tell it from chance |

The first two are not reached. A grievous wound bleeds a dwarf dry in 150 to 250 ticks, and a big hall is that wide: here the bed and the cloth near the fight decide, and that is as it should be.

## What is left

- **The way.** Of the 187 who still died in the quiet, 132 died with somebody on the way. Most had less than two hundred ticks left when the foe was gone.
- **Cloth on the wrong side of a locked door** (9 of 78 in the script's halls, 3 of 109 in the played; 7 of 112 in the last run): the card says so and names the key, but only when it is late. T-NEW, *The cloth is on the wrong side of the door*.
- **A medic who is himself starving or worn out** is still let be, and a soldier who sees a foe stays at his post.

## Not looked at

Halls played by a person: nobody orders anything in the saves, and many starve in the end (360 of 917 dead), which weakens the medics too. Animals' bandages. How often a friend holds a wound in a cavern in a real game: the script never keeps anybody out of one, so that is only seen in the tests.
