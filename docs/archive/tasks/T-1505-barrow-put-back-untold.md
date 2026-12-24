# T-1505 — How to put a barrow's goods back is told nowhere, and a haul by night breaks the truce

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 3) · **Severity:** moderate — the way out of an opened barrow works, and a player will hardly find it · **Size:** M · **Needs:** nothing · **Status:** open

## Why

Amberhollow, Spring 7 to 10. The dialog that opens a barrow says "Put every good back and it sleeps", and a good's Look says "Its keeper wants it back." Neither says how, nor that it must be done by daylight.

- There is no order for it. The one way found was to draw a stockpile inside the chamber that takes the goods, and to allow them. They are forbidden when the barrow opens; the Look card shows "Flags forbidden" with no key to change it, and Stocks, the item's category and `[f]` does.
- The truce holds by daylight only (18, The bearer's truce). Nothing on screen says so: not the dialog, not the keeper's Look, not the good's.
- The hauler does not know it either. Torvald carried the ring toward the barrow by night (ticks 9466 to 9738), was set upon and dropped it at (35,80,27); the job then stood blocked `threatened` for two days.

By day it is one of the best scenes of the feature: Snorri walked past the keeper with the ring in his hands, laid it down and walked out unhurt (ticks 10265 to 10395), and the next sunrise's line said that everything was back.

## What to do

1. Say it. On the good's Look: "By daylight its keeper lets pass whoever carries it back." The same half-sentence in the opening dialog and on the keeper's Look.
2. Give an order for it: a key on the good's Look that has it hauled to a free tile of its own chamber, offered only by daylight and with time to get there before sunset. If an order is too much, hold any haul of a grave's good into its own barrow until daylight.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § The keeper of a barrow (the bearer's truce) and `docs/02-systems/03-terrain-and-mining.md` § Barrows. The truce by daylight is as written there; what is missing is that the player is told, and that a hauler waits for it.
- `docs/02-systems/24-ui-and-input.md` § Confirmations (`c_barrow`).

## Tests

- The three texts name the daylight.
- A grave's good ordered back at dusk is not taken up before sunrise, and is laid in the chamber the next day with the keeper awake and the bearer unhurt.
