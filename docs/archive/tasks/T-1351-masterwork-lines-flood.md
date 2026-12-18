# T-1351 — A legendary crafter's masterwork a day fills the log for years, with the beginner's hint each time

**Closed:** 2026-12-17, in 718424246.

**Source:** play-test 25 (`reports/audits/2026-12-17-playtest-25.md`, finding 4) · **Size:** S · **Needs:** the masterwork notes and the hint · **Status:** open

## Why

In the three-year fortress carried on to Year 7 (`three-years-p2-3-day728.deepholm`, Measure run 50169136324), Vera Runeshield is a jeweller who makes a masterwork ring, amulet or figurine about once a day. From Summer 28 to Autumn 8, Year 7 the log took, for her alone:

- "Vera Runeshield has created a masterwork amulet." (the note), 10 times;
- `♥Vera Runeshield: "I made a masterwork."` (her thought), 10 times;
- the hint "Vera Runeshield made a masterwork amulet. Quality comes from skill: a dwarf who works one craft gets better at it, and from Talented (13) can make a masterwork. Give a workshop one worker [w]." It came again soon after each load, in Year 4 and in Year 7. These saves were written headless, so they may simply hold no hints seen. Check whether a player's own save keeps them.

It was the same in Year 4. Together with the rot and miasma lines (T-1341) they are most of a late fortress's log. A raid's lines scroll away among them.

## What to do

- Fold a crafter's masterworks into a line a day or a season, as the rot alert folds ("Vera Runeshield made 3 masterworks today: 2 amulets, a ring").
- Say the thought once, with the note, not as a line of its own each time; or only her first masterwork of a kind.
- Give the masterwork hint once a fortress, and keep hints seen in the save if that is cheap. Otherwise keep a hint off for a dwarf already Legendary.

## Spec

- `docs/02-systems/12-workshops-and-professions.md` (quality, masterworks), `15-happiness-and-morale.md` (`saw_masterwork`, the thought line).
- `docs/02-systems/24-ui-and-input.md` § Announcements and the log (folding), § Hints.

## Tests

- A UI test: a crafter's three masterworks in a day make one folded line.
- A test that the masterwork hint is not given again after it has been given once in that fortress.

## Progress

- A crafter's masterworks of a season fold into the season's first line, rewritten: "Urist has made 3 masterworks this season: a gold crown, 2 mugs." (`announce.masterwork_many`), moved to the newest place, and the masterwork thought says itself once (24 § Masterworks, 12).
- `hint_quality` skips a maker Legendary in the recipe's skill (a beginner's hint); hints shown are saved with the fortress, so it does not come back after a load (checked).
- Tests: `test/unit/ui/t1351-masterwork-lines.test.ts`.
