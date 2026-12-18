# T-1363 — The three-year script's chops stand open for months with axes loose or held by dwarves at other work

**Closed:** 2026-12-18, in 3263958d3.

**Source:** T-1354 (traces of `three-years-p4-6` at shift 50, runs 50242662362 and 50242666283) · **Size:** M · **Needs:** trace · **Status:** open

## Why

In both timelines of `three-years-p4-6` at shift 50 (t-late-fixes at 63912b855 and its base at 4a4face95) 30 to 52 chops of the timber plan stood open from day 64 to about day 150, with 150 trees standing and no log in stock, and again from day 210 to 285 on the branch:

- The founding woodcutter, a soldier, held the only axe as his tool and hauled for six weeks (days 64 to 106 on the base) while four others with the labor left the chops to him (11 § Assignment).
- On the branch he fell in the day-65 raid and the raiders took his axe; the forge's axe (`keepWoodcutter`) came only about day 150, 85 days on, and the two axes went to general dwarves who planted, hauled and crafted first, nine others leaving the chops to them.
- Wolves killed both holders; their axes lay free (unforbidden, inside) for a month, days 246 to 281, with 44 chops open and four to seven dwarves with the labor, and nobody fetched them.
- Of the few logs felled, the charcoal kiln took most (67 charcoal by day 84).

T-1354 answers the beds (a season with no log beds the fortress in stone); barrels, the still and the carpenter's other work still wait on logs.

## What to do

- Trace why the forge's axe took 85 days, and why a free axe and open chops do not meet for a month (job choice by priority and distance? the chops' reach?).
- Then decide how a player keeps the axe with the woodcutter: woodcutting off for the others while logs are short (11: a dwarf with mining and woodcutting both off drops a carried axe), or the specialist taking a free axe first.

## Spec

- `docs/process/testing-strategy.md` (the three-year script's timber, T-653, T-656, T-661, T-664); `docs/02-systems/11-jobs-and-labor.md` § Assignment.

## Decision

2026-12-18, by the T-1363 agent. Traced on master's timeline (94aa3033f; T-1347 had moved p4-6 at shift 50 onto another timeline, which shows the same spells: no log on days 73 to 121 and 199 to 283), every three days: each axe and its holder, each woodcutter's job and its priority, the Jobs panel's line for a chop, and the forge's orders and job.

- **The rules did what they say; the script's priorities starved the chops.** A priority's jobs are taken nearest first and a job does not age (11 § Assignment). The script designates its chops at ROUTINE (5) and sets its stockpiles' hauling to ROUTINE too, so the woodcutter, with hauling among his labors, hauled nearer goods from day 73 to day 121 while the founder's axe lay free and unforbidden (days 73 to 88) and the forge's from day 109; from day 199 to day 283 the two axes were with him and a cook (general labors) at their nearer work, and the others with the labor left the chops to them as 11 says. Not a loose axe nobody can find: whoever takes a chop fetches the free one. The fix is the player's: while the logs run short (under ten), raise the chops a step (`raiseChopsWhileShort`, by the trees' designation priority, as T-911 raises old digs).
- **The forge's axe:** the order was the script's play too. It was ordered once at ROUTINE and put first, then pushed back by the orders the script put first after it (a study, the squad's greaves), and an axe order of the iron goods further down stood for it (`orders().some(axe)`), so it was made on day 109, 51 days on. The Orders panel showed it `queued` and the forge's job its own wait (the smith eating, busy). Now `keepWoodcutter` keeps an axe order at ROUTINE - 1 first among the forge's orders, behind its studies only (the player keeps a study first, `keepStudies`, and putting the axe ahead of it made the two take turns at the head each day), until the feller has an axe.
- **The kiln:** the script's play. 26 charcoal from 41 logs on days 124 to 139 while the beds waited. The script now holds the wood furnace while the logs run short (unless the squad's kit is being forged), beside T-656's hold for barrels.
- **The game's part: one line that misled.** With the woodcutter hauling, the Jobs panel said "All 3 dwarves with the woodcutting labor are busy with other jobs. It comes next when one is free." It did not come next: a nearer job of its priority did. The panel now says so first, after "more urgent jobs come first": "N jobs of the same priority lie nearer {the dwarves}, and the nearest are taken first. Give it a lower number (more urgent) to have it sooner." (panels.md § Jobs; 11 Player-facing behavior). The other waits on the timeline were already named rightly: "the only axe is with X, at work: haul … make or buy another axe", "N more urgent jobs come first", "in shelter under the Hearth alert".
- **Not done: a holder preferring its tool's jobs.** A worker holding the only axe could take the chops the others leave to it ahead of nearer work of the same priority. It is a rule change to assignment for every fortress, and the player's lever (the job's priority) is now named on the panel; left as is.


## Progress

- Trace of `three-years-p4-6` at shift 50 on master (94aa3033f, branch `t-axes-trace`, not for master: T-1354's season and axe trace, now every three days with each woodcutter's job and priority, the Jobs panel's line for a chop, and the forge's orders and job): run 50282418758, hash `131e80e8473d4329`. No log on days 76 to 121 and 199 to 283; the lines quoted in the Decision.
- Game: `src/ui/job-wait.ts` names the nearer jobs of a job's priority (`nearer`, after `ahead`); strings `ui.job_wait.nearer.*`; panels.md § Jobs, 11 Player-facing behavior. Test `test/unit/ui/t1363-job-wait-nearer.test.ts` (fails without: the line said "busy"). Screenshots before and after in `out/t-axes-shots/` (graphics and glyphs).
- Script: `raiseChopsWhileShort`, the axe order in `keepWoodcutter`, the kiln held in `barrelsForDrink` (three_years_economy.ts); testing-strategy.md. Test `test/unit/t1363-chops-wait-on-axes.test.ts` (each part fails without its fix).
- First after-trace (b91671413, run 50291463232, hash `88494424321483a9`): the raise felled 42 chops on days 58 to 67, logs 8 to 106, none short again until day 225; the axe order and a study took turns at the head of the forge's list, hence the axe behind the studies (beb77acf7).
- After-trace on beb77acf7 (branch `t-axes-trace-after2`, not for master; run 50298927190, hash `d54b29d192a41878`): the founder, who held the only axe as a soldier, fells the raised chops from day 58 (42 by day 79; logs 8 to 103), and the fortress has a log at every look of the three years (master: none at 36 of 105 looks); 21 bedrooms with their beds by day 225 (master: the T-1354 stone-bed switch on day 131); 13, 21 and 51 dwarves at the year ends (master 12, 19, 49). The axe order waits behind the forge's study and is not needed: the founder lives on this timeline.
- Paired sweep on beb77acf7 (run 50298898157) against master's at 94aa3033f (run 50281584207, t-wolves' base, default settings): **pass**; deaths -12.5 (-0.97 noises), living +1.5 (+0.05 noises); rises 18, falls 17. Shift 50: deaths 143 to 93. Largest mover `three-years-p4-4` at shift 50: 47 to 12 deaths, 0 to 75 living. The base's `three-years-p2-4` at shift 100 failed the T-176 invariants on master (a craft job reserving a gone item, T-1366); it passes on this branch.
- CI on beb77acf7: run 50298902605, green, e2e 64 passed.
