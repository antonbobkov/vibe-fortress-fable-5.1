# T-1615 — The Jobs panel tells real trouble from old harmless waiting

**Closed:** 2026-12-25.

**Source:** [play-test 40](../../../reports/audits/2026-12-24-playtest-40.md), § 5 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** done

## Why

In a hall of 60, 107 to 159 jobs were "blocked", nearly all of them old and harmless: trees on a ledge, ice in the middle of the mere, a plot no way leads to. On the saves `24-y4-su`, `28-y4-wi13` and `31-end-y5sp4` the first rows were those, and what mattered was a row among them that said only "waiting": a dwarf's wound with no thread to close it, and 15 places planned for beds with no bed made for them. A new dig with no way to it was folded into one row with a dig 241 days old.

## Decisions

- **Three parts, in this order:** stuck, the work, set aside. Order and colour say it; there are no headings, so the panel keeps its look and its keys.
- **Set aside** is a job with no path that nothing waits for, after 10 days; a hunt at once. A build, a craft, a burial, a patient's care and a tree on a planned building's site are never set aside, however old.
- **The age is the hint's clock** of the jobs with no path, already kept and saved, not the job's: an old dig whose way is shut today is news today. The clock now runs with the hints off.
- **A cell too narrow for its reason names the missing item** ("needs thread"), not "waiting".
- **`[x]` on the row of the jobs set aside does nothing but say to list them first.** It holds jobs of many kinds. Listed, each kind is a row and `[x]` cancels that kind, so a hall is rid of them in a few keys and nothing is lost to one.
- **The cursor follows its row.** With the newest trouble coming in at the top, `[x]` would else meet a row the player did not look at.
- **Ice too far from the bank has its own help.** It said "undug rock all round it. Dig to it…". On `28-y4-wi13` one Floor laid over the mere from the shore let four of the 89 blocks be cut, so the line says that.
- **One line more:** what the dwarves are at. "0 claimed" at the end of Year 5 was a hall in shelter, and nothing in the panel said so.
- **Left out:** naming what lies between (water, a locked door, rock) for a job with no path; the help still names all three. Two species whose names are too long for the column still read "Hunt ×4" twice.

## Done

- [x] `test/unit/ui/t1615-jobs-panel-real-trouble.test.ts`: the parts and their order, old digs apart from new, hunts, digs in their turn, inputs on their way, a tree on a site, the folded row and its keys, the filter, the cursor, one read of the board for ten frames, the clock with hints off.
- [x] Before and after on the three saves, in `out/t-jobs-panel-shots/`.
- [x] `panels.md` § Jobs (*Order*), 11 § Player-facing behavior, 24 § Hints and the constants, the keymap's Jobs panel.
