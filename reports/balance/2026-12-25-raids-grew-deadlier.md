# Why raids at peril 4 grew deadlier on 2026-12-25

**Question.** Twelve in steel on pursue at the mouth of a gatehouse lost 3.7 to a raid at peril 4 in the morning and 7.2 in the evening. Is it the seeds, or one of the day's merges? And what does the hall pay for its archers' waiting behind a comrade?

## Answer

- **It is the own-arrows rule (T-1626, merged as `043d4ab6a`), and not the seeds.** On the same hundred seeds the commits before it play exactly as the morning's base, and those after it exactly as the evening's.
- **It is the raid's side of the rule.** The armies here have no archers. The rule held for every faction, so the raid's archers no longer shot into their own front. That had cost a raid 7 to 11 hits and 3 to 5 dead, and with them its nerve. Without it the raid held out twice as long.
- **Mended:** only the hall's shooters mind who is in a melee. A raid's archers are careless again, as they were, and so are a caravan's guards. The morning's figures are back.
- **The hall's dead by own shots stay rare:** 0.08 a play in play-test 43's siege, against 4.67 without the rule.
- **Waiting costs no lives that can be seen.** In that siege the archers shoot a third as often and stand idle five times as long, and the hall loses no more. A softer rule won nothing. Left alone.

## Which merge

`hold_or_pursue_arena`, mouth, raid at peril 4 (27 raiders), seeds 6000 to 6099, dwarves dead of twelve:

| Base | Steel, pursue | Steel, hold | Iron, pursue | Iron, hold |
|---|---|---|---|---|
| `153a51545`, morning | 3.80 | 4.87 | 7.61 | 8.49 |
| `504c788c8`, before T-1626 | 3.80 | 4.87 | | |
| `043d4ab6a`, with T-1626 | 7.28 | 6.46 | | |
| `8d03513f0`, evening | 7.28 | 6.46 | 11.16 | 9.67 |
| Evening less morning | +3.5 ± 0.5 | +1.6 ± 0.5 | +3.6 ± 0.6 | +1.2 ± 0.5 |

So the lost-nerve rule, T-1632 (freezing) and the rest of the day change nothing in this fight.

## What the raid gained, and the mend

With the two rules of [hold in a siege](2026-12-25-hold-in-a-siege.md) in, the same seeds (100 a case at peril 4, 60 in the others). "Evening" is with raiders who spare their own, "mended" with raiders as before:

| Case | Dead, evening | Dead, mended | Difference | Raiders hit by their own | Loot |
|---|---|---|---|---|---|
| Mouth, peril 4, steel, pursue | 7.21 | **3.79** | −3.4 ± 0.5 | 0.3 → 7.1 | 1.3 → 0 |
| Mouth, peril 4, iron, pursue | 11.16 | **7.62** | −3.5 ± 0.6 | 0.2 → 11.0 | 11.1 → 1.0 |
| Mouth, peril 4, iron, hold | 9.45 | **8.18** | −1.3 ± 0.5 | 0.5 → 4.7 | 4.4 → 1.8 |
| Mouth, peril 2, iron, pursue | 2.05 | **1.15** | −0.9 ± 0.4 | 0.5 → 4.7 | 0 |
| Mouth, peril 2, steel, pursue | 0.93 | **0.67** | −0.3 ± 0.2 | 0.4 → 3.7 | 0 |
| Mouth, peril 2, iron and steel, hold | 1.03, 0.53 | 0.93, 0.43 | −0.1 ± 0.2 each | 0.6 → 2.6 | 0 |
| Behind the gate, siege of 42, sixteen in steel, hold | 6.93 | 7.53 | +0.6 ± 0.7 | 0.4 → 17.2 | 8.9 → 3.1 |

- On pursue the raid's archers also shot a fifth as often in the evening (4 shots a raid against 20): somebody of theirs was always in the way.
- A careful archer also skipped the wait that a careful draw costs. That is not the cause: with the wait put back the raid killed as many (+0.1 ± 0.4).
- The raiders' arrows into their own front are a trade-off the game keeps on purpose ([fun-features.md](../../docs/fun-features.md), *Careless shooters* and *Elves at the depot*). T-1626 ended both without meaning to. Its own arenas did not show the raid's gain.

**With the mend the orders stand as in the morning:** at the mouth at peril 4 hold and pursue are about level. The lead that hold had over pursue on the evening's base came from this fault.

## What waiting costs the hall

`t1626_own_arrows_arena`, crossbow 3; 150 fights a case in the open and in a room, 24 plays of five days of `A05-siege-warned`. Differences are to no rule at all.

| Scene | Rule | Dead by own shots | Own dead in all | Enemy dead | Shots |
|---|---|---|---|---|---|
| Open | none | 0.70 | 9.23 | 11.09 | 258 |
| | as mended | 0.67 | 9.19 (0.0 ± 0.0) | 11.07 | 258 |
| Room | none | 0.33 | 12.17 | 11.49 | 150 |
| | as mended | 0.25 | 12.09 (−0.1 ± 0.3) | 11.63 | 151 |
| Siege | none | 4.67 | 38.08 | 26.08 | 311 |
| | as mended | **0.08** | 34.25 (−3.8 ± 7.1) | 25.50 | 114 |
| | softer | 0.12 | 34.96 (−3.1 ± 7.3) | 25.58 | 112 |

- **Softer:** a comrade who stands behind the target, where only a miss reaches him, holds no shot by this rule. It frees no shots, because nearly everybody in the way stands before the target.
- **A clear line:** a held soldier already steps to a tile beside him that has one. T-1626 tried sending him on toward his target when there is none, which gave no less idling. In that siege the archers stand in a corridor one tile wide behind the comrades who fight in it. The place is wrong, and no rule for the shot mends that.

## Not looked at

- Raids with hexers only, caravans under attack, and archers on open ground beside a long front.
- Hold in steel at peril 4 with the mend, which was not played again by itself.
- No three-year sweep.

Runs, by the commit they played:

- `153a51545`: 51818740024, 51818743159. `8d03513f0`: 51818746340, 51818749326. `504c788c8`: 51818800047. `043d4ab6a`: 51818806343.
- `14fd78ace` with raiders careless as before (now the game; the evening's rule is the arena's `-spare`): 51820615950, 51820619249, 51820622360, 51820625254.
- `cbd18564b` with play-test 43's save `A05-siege-warned` beside it: 51821126341, 51821128830, 51821131662, 51821134381, 51821137296, 51821140260.
