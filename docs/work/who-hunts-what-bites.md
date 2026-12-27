# Who hunts what fights back (play-test 61, item 2): work in progress

The rule is in code on this branch; the switches that end their jobs (item 1) ship from `t-hunts`. On taking this up, merge the newest `t-batch-next` first: `t-hunts` holds a revert of the rule's commit, so bring the rule back with `git revert` of that revert.

**The rule.** A species of temper `territorial` asks Crossbow or Bow 4 of its hunter, an `aggressive` one 14 (`HUNT_SKILL`), and no other of its kind within 10 tiles (`HUNT_COMPANY_TILES`, a guess). Hunting turned on for one dwarf by name (`Labors.huntsByHand`) goes past both; a whole column, row or template (`SetLabor` with `all`) does not. With nobody fit the job is blocked `no_hunter`. 09's reader has `huntSkill`, `shooting`, `standsUpTo`, `company`; 11's board asks it (`standsUp`, `openProblem`, `setHuntsAside`).

**Measured** (run 52171877049, 120 hunts a case, one hunter; killed): deer and neutral beasts 0% at any skill; one territorial beast 4-8% at skill 0, at most 4.2% at 4 (boar 0%); one aggressive beast 55-78% at 0, at most 1.7% at 14; three boars 41%, four wolves 86%, three wargs 88% at 14.

**Left.**
1. The hall-years before and after: branch `t-hunts-probe`, `test/perf/t_hunts_years.test.ts`, `HUNTS_RULE` = `0:0:0`, `4:14:-1` (no company), `4:14:10`; 36 hall-years each, at most 6 jobs at once. Does a young hall go hungry?
2. Words: Jobs `no_hunter` ("waits for a hunter who can stand up to a boar", and that it waits till the beast is alone), its part in `jobTrouble` (work, not stuck), and Animals > Wild for the selected kind (who goes, or nobody yet, and how to send one by name).
3. Specs: 09 § Hunting, State, Reader and Tuning; 11 § Assignment and § Blocking; `Labors` in data-model and schemas/components; `SetLabor` in command-catalog; panels § Jobs, Animals, Labors.
4. Tests of the rule, and of a save without the new field.
5. Delete the probe branch and its worktree.
