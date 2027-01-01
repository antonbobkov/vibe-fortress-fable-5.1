# T-1924 — A walk begun half way turns round and comes back

**Closed:** 2027-01-01.

**Source:** the arena of T-1918 (`test/scenarios/gather-arena.ts`, site `far`) · **Kind:** fault · **Severity:** low to medium · **Size:** S · **Needs:** a paired sweep · **Status:** done: counted, rare, nothing changed

A dwarf who stood at (60,32) in a winding passage, 42 steps from where he was going, was given a way of 105 steps: 31 steps back the way he had come, and the same 31 again. He asked from there because he had stopped for a moment.

The path cache (22 § Path cache) keeps one way for a chunk and a target. Whoever asks from the same chunk joins it at the tile that is *nearest in a straight line*, among the tiles of its first run in that chunk. Where a passage comes back through the same chunk, eight tiles beside itself, the nearest tile of the first run lies behind him on the way, and the way from there leads past him again. A stairwell or two parallel corridors do the same.

**Proposal.** When the joined way is longer than the regions say (`wayLength`) by more than half and by more than some ten steps, it is not taken from the cache: the search is made.

**Check.** A unit test with that passage (dug as `far` in the arena; ask from (52,59) first and then from (60,32)); how often it happens in the play-test saves, before anything is changed; a paired sweep, since ways change everywhere.

## Progress

Branch `t-path-faults`; the probes are on `t-path-faults-probe` (`test/perf/paths/`), not for master.

**What decides, written before the count was read.** The count plays 31 saves of the play-tests 71 to 73 and the 48 of 57 to 68, three days each. Each way served from the cache is set against the best way there is. The mend is made if one step in a hundred that the dwarves walk is lost by it, or one way in a hundred given to them is longer than the regions say by half and by ten steps. Below both it is rare, and nothing is changed.

**What was counted** (run 53110275395, code `5e4d78a57`): 79 saves of 15 play-tests, three days each, 237 days in all. The share in brackets is the middle 95 of 100 over draws of whole saves; several saves come from one hall, so the true spread is somewhat wider.

| | Dwarves | Tame animals | Raiders and monsters |
|---|---|---|---|
| Ways given out | 68,417 | 21,482 | 149,952 |
| of them from the cache | 29% | 17% | 76% |
| from the cache, and longer than `wayLength` by half and by ten steps | 468 | 51 | 159 |
| longer than the best way by half and by ten steps | **176, or 0.26%** (0.17 to 0.38) | 44 | 228 |
| Steps lost by joining the cached way, of all steps walked | **0.93%** (0.72 to 1.19) | 1.31% | 2.34% |
| of them by detours of ten steps and more | 0.39% (0.28 to 0.53) | 0.70% | 0.26% |
| Steps lost in a hall in a day | 38 of 4,100 | 3 of 230 | 48 of 2,036 |

So a hall sees a dwarf walk ten steps or more for nothing about 0.8 times a day, all its dwarves together. The worst was 88 steps for 24. More than half of what is lost goes in detours of less than ten steps.

**Decision: rare, and left.** Both figures lie under the one in a hundred written down above, the lost steps only just, and their interval reaches over it. One reading of the rule says otherwise: 1,222 ways in 68,417 (1.8%) are longer than the regions say, when the searched ones are counted too. But 754 of those were searched and never came from the cache, and 307 of the other 468 are also fair ways: `wayLength` guesses too low there. They are not this fault.

A first run (53109844817) lost 30 of the 79 saves to an error of the probe with fliers. It gave 0.84% and 0.16% and was not used.

**If it is taken up after all.** The rule proposed above would catch 161 of the 176 and would search again for 307 ways that were fair. That costs a search each, some 2 in a hall in a day. It would win back at most the 0.39%; the small losses stay. Ways would change in every hall, so the forced ambushes, the sieges and the halls must all be played for it.
