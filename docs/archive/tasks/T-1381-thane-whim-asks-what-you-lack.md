# T-1381 — The Thane's whim asks for what the fort is short of

**Closed:** 2026-12-22, in 1c7e4f202.

**Source:** the owner's decision, 2026-12-19 (decisions page), on the [fun-features](../../fun-features.md) row "Whims already met" · **Size:** S · **Needs:** — · **Status:** open

## Why

The Thane's whim is often met the moment it is drawn ("33 of 1 in stock"), and every dwarf gets the +4 for it. A whim is meant to be a small goal.

## What to do

- Draw the whim from goods the fort has fewer of than the whim asks (none, or under the asked count), so meeting it takes work.
- If every candidate is already in stock, draw nothing that season rather than a whim already met.
- Keep the whim's mood reward and its lines as they are.
- Paired sweep: no timeline moves for the worse.

## Decision

(Agent, 2026-12-21, the owner away.) Most of this landed before the task opened: since T-1353 (2026-12-17, after play-test 19's "33 of 1 in stock") the draw passes over a row whose judgement would already say met, and draws nothing when no row is left; `test/unit/ui/t1353-thane-unprompted.test.ts` pins it. The gap left was stock the fortress has but the judgement does not count as "in stock" at that moment: a stack forbidden, reserved by a job (on its way to a stockpile) or at the trade depot. Such a whim was drawn as "4 of 10 in stock" and met by the hauling alone. So:

- At the draw, a `stock` row counts its units *lying in the fortress*: in stock, plus forbidden, reserved by a job or at the trade depot. Not counted: units carried (a hauler's load, worn gear, so a squad in superior mail still gets "something superior"), a dwarf's own, installed furniture, a merchant's or foreign goods. Room, tier and engraved rows keep their judgement's count.
- The judgement, the reward (`thane_pleased` for all, `thane_grumbled` for the Thane) and the lines are unchanged; the WhimSet line still counts what is in stock as the judgement does.
- Spec: 10 § The Thane's whim, the draw. Test: `test/unit/t1381-whim-what-you-lack.test.ts` (fails without the fix: the forbidden and reserved cases draw the whim).

## Progress

- 2026-12-22: done on `t-sim-whim-snow`, closed with T-1381 and T-1383 in one change. CI `ci.yml` 51001308910 green on 76517e9f1 (e2e: 64 passed). Paired sweep `measure.yml` 50994704603 against base 50413556533: **pass**, pooled deaths 110.25 → 107.5 (−2.75, −1.27 noises), living 1219.75 → 1222.25 (+2.5); every shift and peril group equal or better. One seed-shift rose: three-years-p2-3 at shift 50, 4 → 6 deaths (all bled out to a raid of 20 and a siege of 32, which came 5 days earlier in the re-rolled timeline: 15 raids against 14, 10 migrant waves against 9) with 80 living against 79; the same seed fell 15 → 7 at shift 0.
