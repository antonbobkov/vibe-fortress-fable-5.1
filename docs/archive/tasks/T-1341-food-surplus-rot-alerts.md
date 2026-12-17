# T-1341 — With a food surplus, rot and miasma alerts fill the log all game

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 7) · **Size:** S–M · **Needs:** a decision on wording and level · **Status:** open

## Why

Once the farms were going, Brambleford had far more food than its 9–10 dwarves ate.

| When | Food | Dwarves |
|---|---|---|
| Winter 1, Year 2 | 508 | 10 |
| Autumn, Year 3 | 470–598 | 9 |

From Summer, Year 1 to the end, the alert lines on screen were mostly about food rotting, and the order stayed the same all game:

- "N food will rot within 3 days; the largest stack is … in Stockpile #2 (Food)" came every day or two. It is a standing alert (24 § Announcements, `LOG_STANDING_ALERTS`).
- Then "Miasma spreads from 17 rotten dimcap in Stockpile #2 (Food)", from the food stockpile in the hall, sometimes ×9 a day.
- Then "Stockpile #3 (Refuse) is full".
- Then "A workshop is waiting for an empty barrel: every one holds something" (T-1317 is the barrel half).

Food fell from 211 to 122 in one summer from rot alone. I raised the meal order to keep 40, added 21 barrels and a cellar. The lines kept coming. They pushed the alerts that mattered off the strip: "The goat is starving", the raid, "No hospital".

Rot is right: a farm that grows more than the hall eats should lose some. The problem is that a harmless surplus reads as an emergency, every day, for three years. The game never says the real cause ("you grow twice what you eat").

## What to do

Decide, then do:

- **A. Scale the alert to need.**
  - When the food left after the rot would still feed the fortress for a season or more, the rot line is a note, not an alert, and comes once a week.
  - It names the surplus: "12 food will rot within 3 days. The hall has 500 food, a season and a half: farm less, or cook and barrel it."
- **B. Miasma from a food stockpile:**
  - rotten food in a stockpile is hauled to refuse before it spreads miasma, as corpses are;
  - when refuse is full, the miasma line says so: "Miasma spreads from 17 rotten dimcap in Stockpile #2: refuse is full".
- **C. Both.**

## Spec

- `docs/02-systems/13-items-and-storage.md` § Rot, and the alert "Before food rots".
- `docs/02-systems/24-ui-and-input.md` § Announcements and the log (`announce.rot_soon`, miasma).

## Tests

- An announcement test: a fortress with two seasons' food raises the rot note at most once in 7 days; one with a week's food still raises the alert daily.

## Decision

A, and the half of B the UI can do:

- With a surplus (the food left after the rot still feeds the fortress a season), the rot line is a note at most once in `ROT_SURPLUS_NOTE_DAYS` (7) that names the stores and the cure: "12 food will rot within 3 days. The stores hold 500 food, 222 days' eating: farm less, or cook it and keep it in barrels." Short of that it stays the daily standing alert.
- Miasma from rotten food during a surplus is a note, at most once a day, that says why; "refuse is full" joins it when the rot has no refuse stockpile with room: "Rotten food spreads miasma: 17 rotten dimcap in Stockpile #2 (Food): refuse is full. …". A corpse's miasma, and any miasma without a surplus, stays the alert.
- Hauling rotten food out of a food stockpile before it spreads miasma (B's sim half) is not done here: it changes the haulers' work and wants its own measurement.
