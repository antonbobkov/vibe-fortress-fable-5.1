# T-832 vault kinds arena

**Commit:** `0be7b703` (branch `t832-vault-kinds`) · **File:** `test/perf/t832_vault_kinds_arena.test.ts` · **Runs:** GitHub Actions `measure.yml -f suite=perf`, 46359204363 (pick), 46359207343 (keg), 46359211305 (rune), 46359214914 (roof and fights) · 24 trials a variant.

## What was examined

The flat test map through the real tick loop. A 5 × 5 vault laid by hand at z 24–27 (floor at z 25), of each kind, holding what stage 10a's rules make of a treasure drawn for the trial. A corridor dug to its west face at z 25 is 10 tiles long and ends in a dead end. A miner opens it in one of three ways: digging with a deepsilver pick (mining 0), packing one keg (mining 5), or setting a burst rune facing east (mining 5). Then 1,500 ticks run. `roof-drowned`: a drowned vault opened from a room on its roof, with its middle roof tile dug away. `fight-<guardian>-<n>`: a tomb opened by hand, with *n* proficient (10) soldiers in steel (spear, helm, mail shirt, greaves) in the corridor, up to 3,000 ticks.

## Results

| Variant | Opened | Ticks to open | Laid of drawn (marks) | The miner | Kind's outcome |
|---|---|---|---|---|---|
| pick-treasure | 24/24 | 1,388 | 5,811 of 5,811 | 0 dead | — |
| keg-treasure | 24/24 (2 misfires, both opened it) | 1,012 | 6,656 of 6,760 | 1 dead (bled out) | — |
| rune-treasure | 24/24 | 600 | 5,811 of 5,811 | 0 dead | — |
| pick-tomb | 24/24 | 1,385 | 14,901 of 14,901 | 24 dead | relic laid 24; the blind stalker standing after 1,500 ticks 0 (the miner, pick in hand, took it with him); miner hit 8 times |
| keg-tomb | 24/24 | 1,017 | 15,713 of 15,713 | 24 dead | relic laid 24; stalker standing 24; miner hit 9 times |
| rune-tomb | 24/24 | 597 | 14,901 of 14,901 | 24 dead | relic laid 24; stalker standing 24; miner hit 9 times |
| pick-drowned | 24/24 | 1,398 | 6,760 of 6,760 | 24 drowned | 348 water in the chamber on opening; after 1,500 ticks 61 in the corridor (all 10 tiles), 282 still in the chamber |
| keg-drowned | 24/24 (4 misfires, all opened it) | 1,006 | 6,030 of 6,163 | 24 drowned | 344 on opening; 64 in the corridor, 240 left |
| rune-drowned | 24/24 | 592 | 6,760 of 6,760 | 24 drowned | 348 on opening; 61 in the corridor, 283 left |
| roof-drowned | 24/24 | — | — | dwarf on the roof unhurt | no water out of the chamber: 350 of 350 left |
| pick-hollow | 24/24 | 1,352 | 8,152 of 8,152 | 24 dead (killed, bled out) | pressure +60, the Deep stirred 24, one emergence, 3 Hollow-born living after 1,500 ticks |
| keg-hollow | 24/24 (6 misfires, all opened it) | 1,026 | 8,171 of 8,238 | 24 dead | pressure +60, stirred 24, 3 Hollow-born |
| rune-hollow | 24/24 | 599 | 8,152 of 8,152 | 24 dead | pressure +70 (the rune's own 10), stirred 24, 3 Hollow-born |

| Fight | Guardian down or dead | Ticks | Soldiers |
|---|---|---|---|
| blind stalker, 3 soldiers | 24/24 | 127 | no death, no one down |
| vault warden, 3 soldiers | 24/24 | 352 | a death in 14 trials (1 a trial on average), down in 6 |
| vault warden, 6 soldiers | 24/24 | 240 | a death in 9 trials, down in 8 |

## Findings

- Every way opens every kind. A deepsilver pick takes about 1,390 ticks, a keg about 1,010, a burst rune about 600. Only the keg loses goods (about 1 to 2% of the worth). Every misfire still opened the vault: the misfire's slab reached the wardstone.
- **A tomb is a fight.** Its relic was laid in every trial; a masterwork deepsilver weapon or gold crown is about 15,000 marks. A lone miner never survives its guardian. A blind stalker falls to three steel spearmen in about 130 ticks without a wound. A vault warden takes about 350 ticks and kills one of three soldiers in more than half the trials; six soldiers bring it down in 240 ticks and still lose one in 9 trials of 24.
- **A drowned vault opened from the side floods a dead-end dig.** The miner drowned in every trial: about 60 units of water fill the 10-tile corridor, deep enough to drown in, and most of the water stays in the chamber. Opened from the roof, none of the water comes out and the treasure stays under it.
- **A Hollow vault** raises the pressure by 60 (70 with a burst rune) and stirs the Deep to level 1. The three crawlers come up inside it and kill the lone miner every time.

## The six-year probe

`test/perf/t832_vault_probe.test.ts` (commit `9375ba96`) plays T-802's six-year probe: the three-year script for six years at peril 2. On the first day of Year 4 (day 337), the map's first vault is made the kind and a stair shaft is cut from the ground above its middle down into its chamber. The base (`none`) cuts the same shaft but stops it on the vault's roof. Runs 46359486727, 46359489755, 46359492883 and 46359495934 (`playtest-1126-p2`); 46359499710, 46359502610, 46359505981 and 46359509011 (`three-years-p2-3`). Years 1 to 3 are the same in every arm.

| Seed | Arm | Year 4 deaths / living | Renown at most in Year 4 | Schedule peril | Sieges | Year 5 | Year 6 |
|---|---|---|---|---|---|---|---|
| playtest-1126-p2 | none | 71 / 17 | 50.3 | 2 | — | 18 / 17 | 20 / 15 |
| | treasure | 92 / 0 | 60.8 | 3 from Year 4 | 32 in Year 4 | wiped | wiped |
| | tomb | 26 / 75 | 61.3 | 3 from Year 4 | 32 in Year 5 | 80 / 0 | wiped |
| | hollow | 79 / 14 (2 killed by the Hollow) | 50.9 | 2 | — | 15 / 11 | 10 / 31 |
| three-years-p2-3 | none | 89 / 0 | 60.6 | 3 from Year 4 | 32 in Year 4 | wiped | wiped |
| | treasure | 79 / 0 | 66.2 | 3 | 32 in Year 4 | wiped | wiped |
| | tomb | 84 / 0 | 62.3 | 3 | 32 in Year 4 | wiped | wiped |
| | hollow | 103 / 0 (1 killed by the Hollow) | 61.1 | 3 | 32 in Year 4 | wiped | wiped |

- **What a treasure vault's renown brings.** On `playtest-1126-p2` the base peaks at renown 50.3 and stays at peril 2. The treasure vault's +10 (60.8) steps the schedule to peril 3 in Year 4, and its siege of 32 wipes the fortress that year. A king's tomb adds no earned renown, but its relic (about 15,000 marks) lifts wealth renown to 61.3 just the same, and the same siege comes in Year 5. On `three-years-p2-3` the base reaches 60 on its own and every arm is wiped by Year 4's siege, as T-802 found.
- **The shaft itself is costly.** It cuts through cavern two's band and breaches it, so even the base loses 71 dwarves on `playtest-1126-p2` in Year 4. The Hollow vault's three crawlers killed 2 and 1 dwarves on top of that.
