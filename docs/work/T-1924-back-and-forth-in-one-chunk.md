# T-1924 — A walk begun half way turns round and comes back

**Source:** the arena of T-1918 (`test/scenarios/gather-arena.ts`, site `far`) · **Kind:** fault · **Severity:** low to medium · **Size:** S · **Needs:** a paired sweep · **Status:** open

A dwarf who stood at (60,32) in a winding passage, 42 steps from where he was going, was given a way of 105 steps: 31 steps back the way he had come, and the same 31 again. He asked from there because he had stopped for a moment.

The path cache (22 § Path cache) keeps one way for a chunk and a target. Whoever asks from the same chunk joins it at the tile that is *nearest in a straight line*, among the tiles of its first run in that chunk. Where a passage comes back through the same chunk, eight tiles beside itself, the nearest tile of the first run lies behind him on the way, and the way from there leads past him again. A stairwell or two parallel corridors do the same.

**Proposal.** When the joined way is longer than the regions say (`wayLength`) by more than half and by more than some ten steps, it is not taken from the cache: the search is made.

**Check.** A unit test with that passage (dug as `far` in the arena; ask from (52,59) first and then from (60,32)); how often it happens in the play-test saves, before anything is changed; a paired sweep, since ways change everywhere.

## Progress

Branch `t-path-faults`; the probes are on `t-path-faults-probe` (`test/perf/paths/`), not for master.

**What decides, written before the count was read.** The count plays 31 saves of the play-tests 71 to 73 and the 48 of 57 to 68, three days each. Each way served from the cache is set against the best way there is. The mend is made if one step in a hundred that the dwarves walk is lost by it, or one way in a hundred given to them is longer than the regions say by half and by ten steps. Below both it is rare, and nothing is changed.
