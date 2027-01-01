# T-1939 — A beast at a shut door looks for a way every other tick

**Source:** [old saves on today's code](../../reports/audits/2027-01-01-old-saves.md) · **Kind:** speed · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

A monster from a cavern has come into the hall and stands two tiles from a dwarf behind a door that it cannot open. The connectivity labels count an unlocked door as open, so the two tiles are on one label and the walk is asked for. The search goes over the whole ground of the monster, finds no way, and is asked for again two ticks later.

Measured in two play-test saves over five days:

| Save | Who | Walks that failed | Tiles looked at |
|---|---|---|---|
| Runehearth, Year 6 (`R8`, play-test 47) | a cave crawler at (64,38,z24) | 122, some 100 of them in 211 ticks | 663,802 of 690,379 in all |
| `f-sp1y3`, Year 3 (play-test 44) | a blind stalker | 59 | 321,019 of 419,034 in all |

In Runehearth that is some 6% of the tick over the five days, and far more while the beast stands there. A hall in which several stand at doors pays for each. A player sees nothing of it but a slower game.

**Proposal:** remember a walk that found no way, by the mover's tile, its class and its faction, until a way of the map changes (`Map3D.wayWrites`, a door locked, opened or broken). A walk from that tile to a tile the search did not come to fails at once. The world must stay the same by hash, or the change needs a sweep: a walk that fails sooner may let the monster turn home sooner.

**Done when:** the two halls above look at less than a tenth of these tiles, a test holds that the second walk searches nothing while the door stays shut and searches again when it opens, and the time of a tick is measured on both.

## Progress

2027-01-01, branch t-path-faults. A search that looks over all the ground its mover can come to keeps it until something changes where anybody may go on it or beside it (22 § A*, *No way out*). A second search from any tile of it fails at once, in the same tick and charged the same nodes, so nothing in the world may differ.

**What will decide, written before the run.** The 150 old saves of `t-old-saves-probe` for five days on 5cc17c9df and on this branch, twice each:

- Every hall without forbidden tiles that part something must end in the same hash. One that does not is a fault of the mend.
- The two halls above look at less than a tenth of the tiles that the failed walks of the beast looked at.
- The tick over all halls is no slower than by 2 in 100.
