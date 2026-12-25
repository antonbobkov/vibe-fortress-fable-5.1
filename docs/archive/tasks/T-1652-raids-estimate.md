# T-1652 — The estimate: twelve trial fights while the screen is open

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** M · **Needs:** T-1649 · **Status:** open

## What to do

§ 5.3.

## Done when

The screen fills in within ten seconds and is honest: over many raids the odds shown are the odds had.

## Built

The rules are in [27](../../02-systems/27-sorties.md) § The reckoning. In code:

- `src/core/reckoning.ts`: the shape the send screen draws (`Reckoning`), the port it is asked through (`Reckoner`), the seeds, the counting.
- `src/app/trial-runner.ts`: an order's trials: the pause, dropping, keeping. `src/app/fight-runner.ts`: fights on other threads; `fight-worker.ts` the thread, `fight-bench.ts` the work, which is the same on the game's own thread where there is none.
- `src/app/sortie-record.ts`: the fight's record from the order and the hall, for the real fight and its trials alike; `sorties.guesses(key)` for a place known by words only.
- The fortress screen's host gives a `Reckoner` (`reckoner()`), one for each send screen that opens.

**For T-1651:** `new FightRunner().ask(record).result` works out a sealed fight again beside the game and gives its whole result, with the digest to compare. Showing it needs a `Pocket` on the game's own thread, as the map view reads the world itself.

## Times

Chromium on a GitHub machine with four virtual cores, the built site in a subfolder, the game drawing behind (`test/perf/t1652-trials.spec.ts`, run 51820685178), with t-raids-cave's fight of 2026-12-25 (e9a0216e7). From the asking, a fresh thread and its file's start included, in seconds; the screen adds a quarter of a second of pause.

| Fight | Threads | First | 12th | 48th |
|---|---|---|---|---|
| cave, 7 against 5 beasts | 1 / **2** / 3 | 0.4 / **0.5** / 0.8 | 1.3 / **1.2** / 1.9 | 3.4 / **2.8** / 4.2 |
| | the game's own | 0.4 | 2.2 | |
| camp, 7 against 13 goblins | 1 / **2** / 3 | 0.6 / **0.8** / 1.1 | 3.6 / **2.7** / 3.0 | 11.5 / **7.7** / 7.9 |
| | the game's own | 0.5 | 5.6 | |
| hold, 14 against 40 | 1 / **2** / 3 | 0.8 / **1.0** / 1.4 | 4.4 / **3.3** / 3.6 | 15.2 / **9.4** / 9.5 |
| | the game's own | 0.6 | 6.3 | |

- A second thread is a third faster over the whole count; a third gains nothing there and starts later, so two are used. Not tried on a machine with more real cores.
- The longest gap between two frames was 33 ms with threads and 38 ms without; one frame of all was late.
- The thread's file is 2.4 MB, 652 KB packed: the systems and the content again. It is fetched when the first trial is asked for, and a test holds it to that.
- Firefox and Safari were not tried.

## Is it honest?

52 orders (six squads against eight caves, two against goblins), 1,000 fights of each on real raids' seeds and 480 on trials' seeds (run 51817490120, `test/perf/t1652_honesty.test.ts`, read by `scripts/raid-trials-honesty.mjs`). It was run on the fight before t-raids-cave's.

**The trials are drawn from the same fight.** Over the 52 orders the share won differs as chance has it, and no more (sum of z² 17.7; 30 of the orders were won every time).

**But twelve are too few.** The 13 orders in doubt (won between 1% and 99% of the time):

| | 12 trials | 16 | 24 | 48 |
|---|---|---|---|---|
| wins shown within two in twelve of the truth (the design asks for 90%) | 89% | 93% | 96% | 98.5% |
| screens with no trial lost | 378 of 520 | 277 of 390 | 173 of 260 | 80 of 130 |
| of those, raids really lost one time in 20 or more | 7.4% | 6.1% | 1.7% | 0 |
| the worst of those: really lost | 9.0% | 9.0% | 9.0% | 2.8% |
| all won: really not won, on average (at most) | 5.8% (24%) | 5.2% (13%) | 4.5% (13%) | 4.0% (8%) |
| real fights with more struck down than the worst trial | 2.4% | 1.9% | 1.1% | 0.6% |

By arithmetic, a raid lost one time in fifteen shows a clean twelve 44% of the time and a clean 48 4% of the time. One lost one time in fifty shows a clean 48 38% of the time: no count that can be waited for finds that.

So the trials go on to 48, and a clean count says what it cannot see: **"None was lost. A chance under one in 16 may not show."** That limit held on 99.6% of all screens. It is not the odds: of the raids with 48 clean trials, 0.1% were really lost. "One in 16 may be lost" would mislead the other way.

Shown and had, all orders at 48 trials: 0% lost shown, 0.1% had; 5% and 7%; 20% and 19%; 42% and 37%; 88% and 91%; 100% and 99%.

**What it cannot be honest about:** a place known by words only. "A few cave crawlers" may be three or five. Three novices with short swords won 54% against three crawlers (turning back at a third down) and none against six and a spider (at the first down); the screen gives the mean of all that fit the words. It says "about", and scouts are the answer. Nor is the party of the screen quite the party at the gate, two days older. That was not measured.

## Changed from the design

- Twelve trials are the first count, not the last: they go on to 48.
- They run on other threads and not in the idle time of the frames, which is now only the fallback.
- The odds are asked again when a third of the trials were lost, however many have run, not at four of twelve.
- For a place known by words only a trial draws from the place kinds' own rule (each grain that fits the words), not a number inside the word.
- A sneak that slipped out and a place found empty count as won in the three numbers.

## Not built

The words on the screen (T-1653's). The honesty run was not repeated on t-raids-cave's fight. To repeat it: `gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1652_honesty.test.ts -f cases='["T1652=0/13", …]'`.
