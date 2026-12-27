# T-1817 — More than one voice

**Closed:** 2026-12-27.

**Source:** play-test 58, where the second goblin mother said word for word what the first had said · **Kind:** feature · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** built

## What was seen

The logs of play-tests 40 to 59 (18 files; about 34 years by the seasons they have lines in, a loose estimate that counts forks again) read for lines that come more than once in the same words. The last column is the total by those years, for five.

| Line | Times | Logs | Most in one log | In five years |
|---|---|---|---|---|
| … has not left, unburied at … | 103 | 13 | 18 | 15 |
| An artifact hums | 93 | 8 | 25 | 14 |
| "We drove them off." | 89 | 12 | 16 | 13 |
| The Thane's wish missed | 88 | 16 | 10 | 13 |
| Somebody has seen a lingerer | 76 | 12 | 20 | 11 |
| A wake for one | 74 | 12 | 13 | 11 |
| A pet adopts a dwarf | 67 | 14 | 13 | 10 |
| "I have mastered my craft." | 58 | 6 | 35 | 9 |
| Laid to rest by a grave | 44 | 12 | 13 | 6 |
| The thief has gone empty-handed | 43 | 16 | 6 | 6 |
| A wake for several | 37 | 11 | 7 | 5 |
| The Thane's wish met | 33 | 12 | 7 | 5 |
| The runner of a raid that was won | 26 | 5 | 9 | 4 |
| … has not left, body lost | 25 | 6 | 7 | 4 |
| Laid to rest by a friend | 21 | 11 | 5 | 3 |
| The Night of Names, ten names or more | 18 | 9 | 3 | 3 |
| Laid to rest by a killer's death | 14 | 7 | 5 | 2 |
| The Night of Names, fewer | 12 | 8 | 3 | 2 |
| A child come of age | 9 | 7 | 2 | 1 |
| A dwarf raised by a bone-caller | 9 | 3 | 7 | 1 |
| The midwinter feast, great | 9 | 8 | 2 | 1 |
| A mother let in, and her leaving with the bones | 2 | 1 | 2 | under 1 |

Two saves played on with the new wordings, one of play-test 58 for 130 days and one of play-test 57 for 150, showed what those logs hide, being of older builds: what the dead do in a week (`announce.lingerer_week.*`) comes every week while anybody lingers, six times in forty days for one line. They were given more for it.

News that is read at a glance stays as it was: kills, deaths, burials (105), caravans (some 90 of each), titles, alerts, the weather, stockpiles, wounds, a raid's counts, a relic taken up (72), a wish made known (125), the grudge book's struck lines (26).

## Built

By [24](../../02-systems/24-ui-and-input.md) § Announcements and the log, *More than one voice*: 310 other wordings for 131 lines, 45 of them true only at times, for the lines above and for the guests, the traveller, the feasts, the captives and strangers, and what the dead do in a week (`src/ui/voices-lines.ts`); some hold only when something has happened (the last mother was let in; the wish before this one was missed; others of the dead are still here). The choice is by turns and saved, and draws from no stream of the simulation.

## Left

1. A relic hums up to 25 times in one log. It has four wordings now, and might rather be told once a season.
2. The pages of a guest and of a traveller in the Units panel have one wording each.
3. The caverns' lines, ideas and webs, and wounds and medicine were left to those who worked on them the same day.
