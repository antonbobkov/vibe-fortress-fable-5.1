# T-1853 A dwarf stands where nobody can stand, in a flood

**Closed:** 2026-12-28.

**Source:** the mend of T-1846, 2026-12-28: random play of daily life, seed 7105, day 431 · **Kind:** bug · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The checker's rule `creature.on-impassable`: during a flood a dwarf stands on a tile that no walker may enter. It comes with and without the mend of T-1846. What became of the dwarf was not looked at, nor whether a player would see anything.

## How to reproduce

`DAYS_SEEDS=7105 DAYS_DAYS=160 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts` (long: on GitHub).

## Done when

- It is known how the dwarf got there, and what the player sees.
- Either the dwarf is moved to a tile that can be stood on, or the checker allows the case and says why.
- A test for it.

## Decision

**How the dwarf got there.** She did not walk there. Gerd Embermantle slept in her bed at (67,40,28), and the script's own deed "flood" poured four tiles of water, five deep, over her at t517260. The checker looked at that same tick.

**What a player sees.** She wakes at once, "Leaving the water", unhurt. Three ticks later the water has spread and is two deep.

**The mend.** The game already does what 10 § Behavior selection says of rising water, so the checker was wrong and not the dwarf. It now allows a dwarf of the fortress in deep water who is leaving it, is unconscious, or has no way out. One who does anything else there is still a finding, and so is every other creature. 22 § Passability says that a tile is asked about for whoever would step onto it, not for whoever stands there.
