# T-1619 — The longer a ghost is left alone, the less it does

**Closed:** 2026-12-25.

**Source:** [play-test 41](../../../reports/audits/2026-12-25-playtest-41.md), finding 4 · **Severity:** to decide · **Size:** M · **Needs:** the owner's word · **Status:** open

## What was seen

Four dwarves began to linger on one evening, Spring 5 of Year 5. The log said so four times. Then it was silent about them for seven weeks, though they tried doors 42 times and kept a room to themselves for 15 nights. After 28 nights each page changed to "Habit: Only stands." By winter three of them stood on one tile in the kitchen and did nothing at all.

The price was real but quiet: no newcomers in summer, autumn and spring, because the hall's spirit was under 55. The ghosts are the reason in part, and nothing on the screen joins the two.

So neglect starts loud and gets calmer. A player who ignores ghosts learns that they can be ignored.

## Why

`src/systems/dwarves/habits.ts` ends each habit after 28 nights, on purpose (10 § The lingering). Of the nine habits only two have a line in the log (`announce.habit.puts_away`, `announce.habit.takes_its_share`), so which ghosts one gets decides whether one ever hears of them again.

## How to reproduce

`S02-four-linger` in `out/t-playtest-41-saves/`, played to summer. `S09-winter16-neglected` has them after three seasons.

## What could be done (pick)

- **A line a week.** The best of the week's habits, from whoever saw it: "Baldr Grimfoot has tried the pantry door again. It was not locked."
- **A second act after 28 nights.** One that has waited a season goes looking for what it wants: it stands by the bed of the friend it waits for, by the anvil for its masterwork, by the squad's weapons for its killer. It shows the player the wish instead of a page doing so.
- **Newcomers say why.** "No immigrants this season: hall spirit must reach 55 (now 48). They have heard who still walks there."
- **Company for the last one.** Our last dwarf lay alone for three weeks and complained that she had not talked to anyone in a while, with four ghosts in the hall. One of them could have come to sit with her.

Not wanted: ghosts that hurt anyone. That they are harmless is part of their charm.

## Done when

The owner has picked, and the pick is in 10 § The lingering with its test.

## Decision

2026-12-25 (orchestrator): all four, kept small. After its 28 nights a ghost stands by what it wishes for, or by the one it waits for; it is no use to the hall and does no harm, as the design has it. One line a week tells the best of the habits. The Population panel and the log name the ghosts when they are why no newcomers come. The last dwarf of a hall gets company. The owner is told and may turn it down.

Built (2026-12-25, build agent), with these choices:
- For its killer it stands by a weapon rack, or without one where the squads train; for a grave by its own body, or by the others' graves.
- The line of the week goes to the ghost that has gone unmentioned longest, not always to the best habit, so that a door rattled for a season does not hide the other three.
- The names of the ghosts are given whenever the hall's spirit is the reason for no newcomers and any linger; their share of the spirit is not worked out.
- Two ghosts of one haunt stand side by side, not on one tile.
