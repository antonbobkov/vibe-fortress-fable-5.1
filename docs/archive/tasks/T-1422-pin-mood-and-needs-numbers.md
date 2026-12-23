# T-1422 — Pin the mood and needs numbers: 15's table, the tiers, the reliefs and the standing thoughts

**Closed:** 2026-12-23, in b90dbc1be.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** M · **Status:** open

## Why

10's tuning table is mirrored; 15's (11 rows) is not, and many numbers of both documents live as literals in the code. Numbers that agree with the spec but no test would catch:

1. **Mood tiers** 40, 65 and 85 (`morale/mood.ts`): only 19 → Miserable and 20 → Unhappy are tested; **productivity** 90, 100 and 105 (only 80 and 115 are).
2. **15's caps**: `NEGATIVE_CAP` 35 and `NEED_PRESSURE_CAP` 20 are pinned only against being lowered; `FLOOR_MARGIN_SHARE` 0.5 passes t767 anywhere in about 0.43–0.71; `UNBURIED_DAYS` 3 by name.
3. **Need reliefs** (`dwarves/activities.ts`): talk 40, with a friend 60, tipsy ×2; raw food 70 (a meal's 100 only as ≥ 50); water 80, alcohol 100; comfort 40 in a decent room (the hall's 20 is pinned).
4. **Standing thoughts** (`morale/standing.ts`): the need thoughts' divisors and caps (hungry and thirsty /5 capped 10, tired /5 capped 8, the others /10 capped 4–5; lonely's 5 is pinned), with the want thresholds repeated as literals instead of read from 10's table; `no_bedroom` −2 after 14 days, `unclothed` −3, `in_pain` at pain ≥ 20 (−pain/10, capped 8), `bedridden` −6, `thane_hall_grand` +2 at tier ≥ 4, `thane_hall_bare` −1 at tier ≤ 1. These are written in the code, not read from the thought rows: editing `personality-and-thoughts.md` changes nothing.
5. **Event thoughts**: `healed` 5 + 2 × tier and `eased` halved (`thoughts.ts`); `saw_sunlight` after 7 days underground; `admired_statue` at quality ≥ 2, within 1 tile, once a season; `skill_milestone` levels (see [T-NEW milestone](T-1414-skill-milestone-level-20.md)).
6. **Sulks**: the weep's day at the hearth, the day off, the hoard and break filters (crafts; furniture of quality ≤ 1).
7. **Reach**: a talk within Chebyshev 2, a witness within 8 tiles.

## What to do

- Add 15 to the mirror tests (its constants live in `morale/mood.ts` and `morale/standing.ts`; `NEED_WEIGHT` waits on [T-NEW tuning constants that tune nothing](T-1416-tuning-constants-that-tune-nothing.md)).
- Make the standing thoughts read their values from the thought rows (the content row's value as the cap, a divisor column) and the want thresholds from 10's table, so the spec's numbers are the game's.
- Unit tests at literal values for 1, 3 and 5: mood 39/40, 64/65, 84/85 and their productivity; each relief; a healed thought at each tier; a statue admired at 1 tile and not at 2.

## Spec

- `docs/02-systems/10-dwarves.md` § Needs, § Social, comfort, joy; `docs/02-systems/15-happiness-and-morale.md` § Tiers and effects, § Thoughts, § Sulks, § Tuning constants; `docs/03-content/personality-and-thoughts.md`.

## Tests

As above; reading the thoughts from content must leave every world hash unchanged.

## Decision

- **The standing conditions read their rows.** `no_bedroom`, `unclothed`, `bedridden`, `thane_hall_grand` and `thane_hall_bare` take their row's value; `in_pain`'s divisor, cap and threshold are parsed from its row ("−(pain / 10), min −8", "pain ≥ 20"), `no_bedroom`'s 14 days from its trigger, the Thane's hall tiers from the triggers with the tier index from `roomTiers`, and `healed`'s 5 and 2 a tier from its formula. Parsed from the authored text, as T-1416 reads the need thoughts, rather than a new divisor column: no content schema change, and every value is the one the code had, so no world hash moves.
- **The want thresholds** stay 10's `WANT`; a test ties each need thought's threshold to it.
- Code and spec agree on every number pinned; no mismatch found. The talk relief was already pinned by T-1402, the skill milestone levels by T-1414.

## Progress

Done on t-pins-1222b: `test/unit/t1422-mood-and-needs-numbers.test.ts` (15 tests): 15's mirror; tiers and productivity at 19/20, 39/40, 64/65, 84/85; the three caps; the floor's margin at 67/68; each need thought's terms; the conditions at their bounds; healed at tiers 0–5 and eased; saw_sunlight at 6 and 7 days; a statue at 1 and 2 tiles and of common quality; talk and witness reach; the sulks' day off, hoard and break targets; meal 100, raw 70, alcohol 100, water 80, a decent room's sit 40.

ci.yml run 51278927976 green on e80bb936b (e2e: 64 passed).
