# T-NEW — A dwarf stands idle in Fighting for two days on three-years-p4-2, shift 100

**Source:** [T-860](T-860-sealed-pocket-monsters-unheard.md) (master's base sweep 46900756216 on `0cecaa3d`, job `sweep (p4-2, 100)`) · **Size:** S · **Needs:** — · **Status:** open

## Why

The sweep's `three_years_seeds` invariants fail on `three-years-p4-2` at shift 100, on master and identically on T-860's branch (run 46907118540, no timeline moved): `dwarf.frozen-2d (idle/Fighting) from tick 357600`, Norna Thunderstair at (32,35,26), behaviour `idle`, activity `Fighting`, target 61616 unchanged since tick 355145, every need full. A dwarf held on one target for two days without fighting it is stuck: the target is probably gone, unreachable or not a creature any more, and nothing drops it.

## What to do

- Trace the seed at that shift through `measure.yml -f suite=scenario` (or a trace run) around ticks 355000 to 357600: what entity 61616 is, and why the dwarf's target is not released (16 § Targeting, `TARGET_LOSE_TICKS`; 10's brain on a soldier or a civilian defending).
- Fix the release, with a unit test of the stuck case, and run the sweep paired with its base.
