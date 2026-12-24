# T-1545 — The hall's drink runs out with no warning

**Closed:** 2026-12-24.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 4) · **Severity:** major — the first word is "2 dwarves are dying of thirst", and 33 were two days later · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Autumn 12 to 17, Year 2, 39 dwarves after two arrivals of 12. The drink fell to nothing. The top bar read "Drink 3" in its ordinary colour. The log said nothing until Autumn 15: "2 dwarves are dying of thirst: Jarl, Signe." The line then came again 22 times in two days, each a name or two longer, to 33. I had no farm, and the still had nothing left to brew.

Food has its lines: "Food is running low: 174 left, and the hall eats 322 a season", "72 food will rot within 3 days … 38 days' eating". Drink has only "Still #1 skips its brew drink order: no plant within reach", a note that also comes when the barrels are full of ale.

## What to do

Proposal:
1. An alert when the drink in reach falls below what the hall drinks in `DRINK_LOW_DAYS` (about 5), once until it is over twice that again: "Drink is running low: 24 left, 3 days for 39 dwarves. The still has no plants to brew." The second sentence is the still's own reason, or that there is no still or no order.
2. The number in the top bar in the alert colour while that holds; the same for food, by its own mark.
3. The thirst line told again only when the number has doubled, or each half day.

## Spec

10 § Eating and drinking or 13 § Player-facing behavior; `ui-screens/fortress-screen.md` (the top bar); 24 § Announcements.

## Tests

A hall of 10 with 60 ale drinks it down: one line, at the mark, naming the still's reason. No line where open water that dwarves drink from is in reach. The bar's colour follows. A growing number of the dying gives few lines.

## Decision

As proposed, with these choices:

- **Twice, not once:** a line as the drink runs low and one when none is left, then nothing until the hall has held twice the mark or a season has gone by. What was told is saved, so a load does not tell it again.
- **Water silences it.** A hall that reaches a working well or open water is never told and its number not coloured. A frozen brook, or one a locked gate shuts out, is no water in reach.
- **The drink the hall can get at:** what lies in the region most of the dwarves stand in. Forbidden, locked away or at the depot is counted apart in the line. A unit a hauler holds still counts, or a barrel on its way would raise the alarm.
- **Not on the first day**, neither the line nor the colours.
- **The food's mark** in the bar is `hint_food`'s (five days). The season's mark of the order line would colour it most of a first year.
- **The dying of thirst:** the day's line is news as its number doubles or half a day on, and names six. The hungry have the same rule, as they have the same line.
