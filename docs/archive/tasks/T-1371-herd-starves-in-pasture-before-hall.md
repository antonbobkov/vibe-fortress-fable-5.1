# T-1371 — Decide: before the hearth is built, a grazed-out herd starves inside its pasture while the panel says "its grazers graze outside"

**Closed:** 2026-12-18, in 742c6c638.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 2) · **Severity:** major (4 of 6 goats dead in four days, beside a marsh full of grass) · **Size:** S · **Needs:** owner's pick · **Status:** open

## Why

The wetland (seed `deep-8980-1`, Mirereach at 41,8). I embarked with 6 goats and drew a 15-tile pasture by the wagon (12 grass), then moved all six onto it with [m]. The panel warned "Feeds 0 of 6 grazers" and "Grass for 1 day at 6 grazers". The hall was still to be dug, so there was no hearth yet.

- Spring 2: "Pasture #2 will be bare in 1 day: 6 grazers, 12 grass."
- Spring 4–5: "The goat is starving: Pasture #2 feeds 0 of 6 grazers." (four times)
- By Spring 14: "A goat has starved to death." ×4. Two goats were left, standing on the bare pasture (`goats-bare-pasture.webp`).
- All the while the pasture's panel read "Resting: its grazers graze outside until it has 6 grass".

08 § *Breaking out*: "Before the hall it stays: grass regrows only beside grass … a herd let out about a small pasture would eat the grass it regrows from." So this is the spec's rule. But the panel promises the opposite, and the starving line doesn't say why the goats stay.

I replayed the same start with a hearth built on Day 1 (a testing embark with six blocks). On Spring 3: "The goats broke out of Pasture #1 to find grass." The herd grazed about the wagon and the hall, the pasture grew back, and none starved (`clips/goats-rest.png`). So the resting works as designed once a hearth stands. Before one, it is a trap, and a new player who drew a pasture on Day 1 falls into it.

## Options

- **A. Let a starving grazer out before the hall too (my pick).** Keep it in while it is merely hungry, as now, to protect the regrowth. Once it is starving (condition at the starving mark), it breaks out and grazes about the wagon as an unassigned grazer does before the hall. A few tufts lost is better than a dead herd.
- **B. Keep the rule, say it.** Before the hall, the panel reads "No hearth yet: its grazers stay in. Widen it [e] or give them another pasture". The starving line adds "(no hearth hall yet, so it stays in)". The *Resting* line shows only after the hall.

Either way, the *Resting* line should not promise grazing outside when there is no hall.

## Spec

- `docs/02-systems/08-animals-and-domestication.md` (§ Pastures and feeding: *Breaking out*, *Resting*; § Player-facing behavior, the pasture panel and the starving line).

## Tests

- For A: a system test where a starving grazer in a bare pasture before the hall walks out and eats grass outside.
- For B: a UI test where, before the hall, a bare pasture's panel says its grazers stay in, and the starving line says why.

## Decision

2026-12-18, by the orchestrator: yes, as the play-tester suggests. A grazer that is starving (not merely hungry) leaves a bare pasture to graze even before the hearth hall stands, and goes back when the pasture regrows; the T-1346 hall rule stays for merely hungry grazers so the grass round the fence can regrow. The pasture line must not say "Resting: its grazers graze outside" when they cannot.

## Progress

- 2026-12-18 (branch `t-sand-herd`): done as decided. Before the hall a starving grazer (condition 100) breaks out of a pasture with nothing left for it, as an unassigned grazer before the hall does (grass within 6, ambling about the wagon); out, it keeps out while the pasture has nothing or rests (*Resting* now holds before the hall too), and goes back once it regrows to its mark; a starving one is not held out before the hall (no grazing ground promises grass outside), so it goes back for each tuft the pasture regrows. A merely hungry one stays in. Seen in `tame.test.ts`'s products test: a cow and a sheep on 20 grass with no other grass near broke out starving, ate the few tufts by the fence that the pasture regrew from, and starved; the test now lays a meadow about the pasture. The pasture's resting line before the hall reads "Resting until it has 32 grass: no hearth hall yet, so its grazers go out only when starving". Tests: `test/unit/animals/t1346-pasture-breakout.test.ts` (T-1371), `test/unit/ui/t1335-herd-lines.test.ts` (T-1371). The food probe (`three-years-p0-3`) on the branch, run 50413560259, is byte-identical to master's at 3b25c35af, run 50423801658: herd 4 4 4 4 / 2 2 2 4 / 4 4 4 4, two sheep starved in Y2 spring on both. That loss is master's since T-1355 (which had none, run 50266254987), not this change's: T-NEW food-probe-sheep-starve-y2-spring. Paired sweep 50413556533 against master's 50407664186: pass, 0 of 80 timelines moved. CI 50413553616 green, e2e 64 passed.
