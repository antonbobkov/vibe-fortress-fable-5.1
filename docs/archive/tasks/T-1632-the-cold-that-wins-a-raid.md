# T-1632 — A raid shut out of a tundra hall in a cold snap freezes, and nothing says it was the frost

**Closed:** 2026-12-25, in a3a0f4056.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 7 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

With the hall wholly shut, a raid of 34 burnt the yard and stood there in a cold snap (-25°C). "11 fell, 1 caged, 22 left behind unconscious": they lay in a line in the snow, and the squads went out the next day and killed them where they lay. The ambush of Winter 1 and the bandits of Winter 2 went the same way. Our archers on the gallery took frostbite.

It is a splendid sight, and it is a sure win: in a cold land, shut the door from late autumn to spring.

## Why

17 § Frostbite: at `COLD_INJURY_C` (-25°C) and below, each hour outdoors hurts a limb, and pain fells the creature. Goblins wear nothing against it and their party takes no notice of the weather, only of its losses.

## How to reproduce

`A12-raid-hatch` and `B4-frozen-raid` in `out/t-playtest-43-saves/`.

## What to do

My pick: keep the win, tell it, and let them learn.

1. Say it: "The goblins are freezing in the snow before the gate." once, and "22 were left behind, frozen" at the end.
2. A party with nothing to break and the frost on it goes home after half a day, some of them lame. That is what the living do. Fewer frozen heaps, the odd one still.
3. A row in `docs/fun-features.md`.

## Done when

A player who shuts the gate in a cold snap reads what the snow does, and it is decided whether a raid may stay until it is dead.

## Decision

2026-12-25 (orchestrator): All three: the win is kept and told, and a party that can break nothing and freezes goes home after half a day.

### As built

- The raid of `A12-raid-hatch` had a trade depot to break until the end, so "nothing to break" alone would have left it standing in the frost. A raid also goes when all that is left of its share is in the hands of its bands: those finish and follow. While more is left than the bands hold, or a breaker has work, it stays.
- A siege stands it for a day, twice a raid's half day.
- Bandits and ambushes wreck nothing, so the frost alone sends them, unless one of them is at a door. An ambush that has not sprung is not told of. On a run of `A13-ambush-hums` the bandits went home by themselves before the half day was up, so for them the rule seldom matters.
- On `A12-raid-hatch` the raid turned home at tick 498,381, about 400 ticks sooner than before. Most of it still fell on the walk: collapse comes after 16 to 20 hours of such cold, and the walk is long. The win is kept.
