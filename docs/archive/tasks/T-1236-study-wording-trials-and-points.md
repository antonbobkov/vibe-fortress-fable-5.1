# T-1236 — A study is counted in trials in one place and in points in another

**Closed:** 2026-12-15, in 3754296a.

**Source:** play-test 13 (`reports/audits/2026-12-15-playtest-13.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** open

## Why

The same study reads differently in different places (`reports/audits/2026-12-15-playtest-13/07-trials-vs-points.webp`, `08-workshop-studies.webp`, `13-kitchen-studies.webp`, `10-nothing-to-try-yet.webp`):

- **Build list, before ordering:** "Bowyer's workshop · at the carpenter's workshop · 3 trials · 1 log each (42)".
- **Build list, after ordering:** "being worked out · 0/60".
- **Workshop panel:** "Wood furnace · 60", "Farmer's workshop · 30".
- **The foot:** "A trial uses 1 plant and adds 20. Melkorka Grimhold needs 2 more."
- **Orders:** "Study: Fittings 50/60".

A new player cannot tell that 3 trials and 0/60 are the same thing, or what "needs 2 more" counts. The number in brackets also changes meaning within one list. On a building row it is how many could be built ("2 logs (34)"). On a study row it is the stock of the trial's input ("1 log each (42)"). Before any workshop stands, the list ends "18 more: nothing to try them with yet" (later "11 more"), which reads as if items were missing, not workshops.

## What to do

- Count a study in one unit everywhere the player sees it. Trials fit the Build list. If points stay, say "points" once, for example "0/60 points" and "Fine cooking · 60 points".
- Make the foot say whose trials it counts: "Melkorka Grimhold would need 2 more trials".
- On study rows, say what the bracketed number counts ("1 log each, 42 in stock"), or drop it.
- Reword "nothing to try them with yet" to name the missing workshops: "18 more at workshops not built yet".

## Spec

12 § Studies (the player's view) and 24 § Build menu (the To work out section). Strings in `src/ui/strings.ts` (`ui.study.*`, `ui.workshop.study_*`) and `docs/03-content/ui-keymap-and-screens.md`.

## Tests

UI tests on the Build list's study row before and after ordering, the workshop panel's study row, and its foot. They should all use the same unit.

## Decision

- Points are the unit, said with the figure: "0/60 points", "Bowyer's workshop · 60 points", "Study: Fittings 50/60 points · in progress". Trials alone would not do: a trial adds more points for a more skilled dwarf, so a study's progress has no fixed count of trials. Trials are a count of items for a dwarf, always with the word: the Build list row reads "60 points: 6 trials of 1 log, 5 in stock", the foot "A trial uses 1 plant and adds 20 points. Melkorka Grimhold would need 2 more trials."
- The bracketed stock on a study row became "N in stock".
- The Build list's last lines split: "N more at workshops not built yet" (host not built), then "N more with nothing in stock for a trial" (host stands, no trial's stuff).

## Progress

- Done with T-1228 on its branch: strings `ui.build.study_*`, `ui.workshop.study_points`/`study_size`, `ui.study.explain`, `ui.study.ordered_at`, `ui.orders.study_row`; 12 § Player-facing, `fortress-screen.md` § Build tool, `panels.md` §§ Orders, Workshop. Tests: `test/unit/ui/t1235-study-playtest.test.ts`, `t1226-studies-ui.test.ts`; goldens `render/t1226-studies`, `iso/gui-studies-{build,orders,workshop}`. Shots: `out/t-benches-hints-shots/after-*-1-build-list.png`, `after-*-16-build-points.png`, `after-*-13-workshop-t.png`.
