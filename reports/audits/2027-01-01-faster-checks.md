# Faster checks

A unit shard takes 8.1 minutes on average where it took 14.9, and the slowest of a run 10.7 where it took 18.2: a little short of the half that was asked
for. Part of that is a fifth shard; all the unit jobs of a run together take 41 minutes of GitHub's machines where they took 60. No test was taken out,
skipped or made weaker, and no game code was changed.

## Before and after

Minutes of a whole job on GitHub, set-up included.

| | Before (11 green runs) | After (4 runs) ¹ |
|---|---|---|
| A unit shard, mean | 14.9 (11.0 to 20.8) | **8.1** (5.6 to 10.8) |
| The slowest unit shard of a run, mean | 18.2 | **10.7** |
| Unit jobs | 4 | 5 |
| Runner minutes of all unit jobs | 60 | 41 |
| e2e | 9.3 | 10.2 ² |
| checks | 4.7 | 4.6 |

¹ Runs 53175290163, 53183285473, 53185220260 and 53187232236. Every unit job was green. In the first, two e2e tests failed: they play test worlds in the
browser, and the copied world used a part of Node. That is mended, and the other three runs are green throughout.

² Nothing was done to make the e2e suite faster. Whether the difference is more than chance was not looked into.

GitHub's machines differ by more than two to one in speed, so the same shard takes 6 minutes one time and 10 the next. The fair comparison is both set-ups on
one machine, one after the other. Seconds, from the five jobs of the fault proof below:

| Test files | Before | After | |
|---|---|---|---|
| combat, health, defense, threats, the scenarios of Milestones 6 and 7 | 590 | 395 | −33% |
| jobs, dwarves, workshops, items, a third of ui, the scenarios of Milestones 2 and 4 | 720 | 334 | −54% |
| health, combat, saves | 278 | 167 | −40% |
| ui and the screens | 915 | 343 | −63% |
| paths, terrain, jobs, animals, threats, the scenarios of Milestones 1 and 3 | 533 | 331 | −38% |
| together | 3,036 | 1,570 | −48% |

**An agent's ten test files** (105 tests, `--maxWorkers=2`, on the owner's computer): 17.4 s before, 9.0 s after. The first run in a new worktree, which
compiles everything once: 27 s and 18 s.

## Where the minutes went

Processor seconds of the whole suite before the change, from a profile on GitHub (run 53159036964; `m8` and `inventory`, 850 s more, were too large to read):

| | Seconds | Share |
|---|---|---|
| Playing the game | 3,300 | 36% |
| Loading the game anew for each of 1,880 files, and jsdom | 2,400 | 26% |
| Building worlds: the flat map, the path labels, the systems' first look | 1,720 | 19% |
| World hashes | 660 | 7% |
| Clearing memory | 390 | 4% |
| The heat of the magma, on the first tick | 360 | 4% |
| The rest | 350 | 4% |

Twenty files of 1,880 were a third of all test time; the longest, `defence_year`, takes 6 to 10 minutes alone. The table of durations by which the shards are
split was out of date: 598 files were missing from it, 45 minutes' worth.

## What was done

| | What it gave |
|---|---|
| **Test files share their processes.** The game is loaded once a process, not once a file. Scenarios, property tests and files that replace a module keep a process of their own | importing: 1,900 s to about 480. jsdom is made once a process too; what that gave was not measured apart |
| **The flat world is copied.** Map, path labels and the magma's heat are made once a process by the game's own code; each world gets a copy | a flat world: 220 ms to about 50; the heat on its first tick: 75 ms to under 2 |
| **Two games are compared without hashing the map.** Fourteen test files hashed two games every tick. There the map is now compared byte by byte, the rest by its hash | one comparison takes a fifth of the time; the sum over the suite was not measured again |
| **Long scenarios have files of their own**, and the command fuzz has three | no file but `defence_year` and `inventory` is longer than 5 minutes |
| **Five shards, and a new table of durations** | shares that are even again |

Tried and dropped, for they gave nothing or a few hundredths: threads in place of processes, more memory for young objects, other settings of the memory allocator, a fourth test
process (the machine has two real cores).

## What keeps shared processes honest

- The game and its graphics are loaded first, always in the game's own order.
- A file that leaves something changed (the content registry, the graphics kit, a method of the world, `Math`, `Date`, a global, an environment variable) fails, and is told what it left.
- Timers, frames and key listeners a file leaves running are ended after it, and the page is emptied.
- Six files that need an untouched process are named in `ALONE` of `test/projects.ts`, each with its reason.
- **Shuffled orders**: every unit test passed in runs 53168728787, 53170245056, 53175290163 and 53185220260, four orders in all. In the second the link check alone failed, since this report was not written yet. The last has all the code as it is now. Run 53187232236, in the usual order, is the finished commit but for this report.
- `gh workflow run ci.yml --ref <branch> -f order=<any word>` shuffles again at any time.

The first shared runs found one real weakness: two scripts of the three-year hall read a priority from each other while they load, and had none when another
of them was loaded first. The number now lies in a file of its own.

## Is every test still there?

File by file against the last run of the old set-up (53179827922, 1,891 files, 10,760 tests) the new one (53185220260, 1,902 files, 10,783 tests) has every
test. The long scenarios have moved to files of their own, the command fuzz counts as three, and 21 tests are new: those of the shared processes, the copies
and the order.

The command fuzz is the one test that does not play just what it played: its three parts each begin the same row of chance numbers, so two thirds of the
commands get other random trials than before, as many as before.

## Does the suite still catch faults?

One rule broken at a time, the same files run with the old set-up and the new, on one machine (runs 53172101744 and 53177894800):

| Broken | Tests run | Fail before | Fail after |
|---|---|---|---|
| Combat: the shortest attack cooldown 30, not 12 | 1,316 | 7 | the same 7 |
| Jobs: a dwarf's labor priority counts for nothing | 1,977 | 2 | the same 2 |
| Save: treatments still to come are left out of the save | 1,308 | 1 | the same 1 |
| Text: the key of "Unconscious" renamed | 3,380 | 4 | the same 4 |
| Paths: a step may cut the corner of a wall | 1,468 | 10 | the same 10 |

Two first picks were poor. Blunt damage through armor at 60%, not 30%, is caught by two tests that pin the number, before and after. And **the save field
`lastAttacker` of the health system can be dropped from the save with none of 1,308 tests noticing**, before or after. That is a gap in the tests, not in this change.

## For you to decide

**`test/scenarios/inventory.test.ts` plays again every short scenario that `m0` to `m8` play.** It attaches a recorder that changes nothing, to see that every
command, event, job and building turns up in some scenario. What the scenarios themselves check is checked twice. It takes 2.5 minutes on a fast, idle
machine and 5 to 10 in a shard: some 5% of the suite, and the second longest file. The recorder could sit in the milestones' own suites, each writing down
what it saw, and a last small job could put the lists together. Or the inventory could leave out more of the long ones: `he_infection` alone is 70 s. I
changed nothing.

## What was left

- **`defence_year`** is one game of two years and cannot be split. The shard that holds it is never shorter than it: 6 to 10 minutes. With `inventory` it decides the slowest shard.
- The **e2e suite** (about 10 minutes) is now as long as the slowest shard. It was not looked at.
- The raid tests (`test/unit/sorties`) play the same hall for weeks in a dozen files, some 500 s. Each has another end to its raid, so there is no common piece to keep.
- 233 test files load the content tables once more for themselves, about 0.1 s each. Sharing one copy needs a look at which of them change it.
- Three follow-ups are filed: the first tick and the path labels, the world hash, and the modules that import each other in a circle.

## Coverage

Coverage still counts right when files share a process: two test files run in one process cover exactly the 22,413 statements that they cover run apart.
It takes as long as with a process per file (40 s against 43 for those two).

The whole suite with coverage, which only a milestone gate runs (`scripts/gate.mjs`), was **not** seen to its end: on one machine of GitHub's it was stopped
unfinished after an hour and 45 minutes. So it is not known whether the thresholds still hold.

## Not checked

- The coverage thresholds over the whole suite, as said above.
- Whether the suite stays even as it grows: the table of durations still has to be refreshed by hand (`docs/04-implementation/tooling.md`).
- The five faults were looked for in the test files that belong to them, not in the whole suite.
- How much memory the shared processes take. No run on GitHub failed for it; a local run of the whole suite was not tried.
