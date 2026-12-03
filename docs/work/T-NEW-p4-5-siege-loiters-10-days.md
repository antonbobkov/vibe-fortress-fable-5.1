# T-NEW — A Gloam siege loiters ten days with its goal unreachable on three-years-p4-5 (master)

**Source:** [T-876](T-876-shelter-fight-monsters.md) § Measurements (base sweep on master `1b113b34`, Measure run 47110983410, job `sweep (p4-5, 50)`; the change's run 47110988606 fails the same way) · **Size:** S · **Needs:** — · **Status:** open

## Why

On master `1b113b34`, `three-years-p4-5` at shift 50 fails the T-176 invariants:

```
party.active-over-10d (siege/loiter) from tick 222000: t222000: party 50332596 gloam siege state loiter since t216382 arrived t208801 members 36/41 size 31 loot 40 goalUnreachable=true walkUnreachable=undefined outcome=undefined
```

A siege of 36 that arrived at t208801 has loitered since t216382 with its goal unreachable and has not left for more than ten days. 18's loiter is meant to end in a retreat once its deadline passes; here it does not, perhaps because the siege breakers (T-827) keep it, or the fortress is shut in (T-872).

## What to do

- Replay `three-years-p4-5` at shift 50 on GitHub from tick 208801 and log the party's state, its breakers' plans and why the loiter does not time out.
- Fix the cause in 18 (or the script, if it is the script's gate), with a unit test; edit 18 § Party AI if the rule changes. Check against T-870, T-872 and T-873 first: it may be one of them.
