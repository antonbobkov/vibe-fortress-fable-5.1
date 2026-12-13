# T-1140 — A dwarf walking to bed counts as asleep in a fight

**Closed:** 2026-12-12, in 7ff56305.

**Source:** T-NEW sleeper slides (`T-1139-sleeper-slides.md`): 10 sets the `sleep` activity when a dwarf sets out for bed · **Size:** S · **Needs:** — · **Status:** open

## Why

16 § Melee gives an attacker +40 to hit a defender "unconscious or asleep", and `combat/melee.ts`'s `isAsleep` reads the brain's `sleep` activity alone. 10 sets that activity when the dwarf sets out for its bed, so a dwarf walking across the fortress to bed is hit as if asleep in it. The graphical map now draws it walking (the scene's asleep is "lying where it sleeps").

## What to do

Decide in 16 § Melee whether "asleep" is the errand or lying in bed. If lying in bed, make `isAsleep` the scene's rule (the sleep activity, on its target tile, with no path; `core/movement.ts`'s `liesDown` is close) and pin it with a unit test. It moves the world hashes: a sim rule change, with its paired sweep.

## Decisions

- Asleep is lying where it sleeps (10 § Sleeping, core's `liesAsleep`): the sleep errand, on its target tile, with no path. One rule for 16's to-hit (+40, no parry or block), 22's crowd (`liesDown`), 23's scene and the panels' words: "Going to bed" in Look, the Units list, the hover line, the squad's status line and the trade's wait line.
- The errand stays the errand where a rule is about the errand and not the sleep: rest falls from setting off, the bed is held from the choice, a critical hunger or thirst ends the errand at the hour, the Broker on it is away for the trade, and a soldier on it serves a need. 10's talks already used lying asleep.
- The glyph state colour stays `asleep` from setting out (T-1139's decision for 23's step 6); only the words change.

## Measured

Paired sweep 49019148827 (base `e17ffb14`) → 49022501291: pass, deaths −12.5 (± 12.79, floor), living +11.25 (± 36.3); every timeline moved. defence_seeds 49019151830 → 49022505842: pass, 7.13 / 6.88 → 7.25 / 7.00. Both sweeps carry master's `dwarf.frozen-2d` invariant findings (25 and 26 seed jobs), which are not this change's (`T-1151-sweep-soldiers-frozen-on-duty.md`).
