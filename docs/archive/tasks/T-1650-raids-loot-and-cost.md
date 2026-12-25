# T-1650 — What comes home, and what it costs

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** M · **Needs:** T-1648, T-1649 · **Status:** built

## What to do

§ 4.3, § 5.6, § 5.8, § 5.9. Loot by weight and by the list, the miner, the newts, wounds, deaths, bodies, kit left behind.

## Done when

The takings are in the hall, the dead are mourned, and goods and dwarves add up.

## Built

The rules are [27](../../02-systems/27-sorties.md) § Coming home, § What the hall lacks and § What a cave is worth, the rows [places.md](../../03-content/places.md), the thoughts [15](../../02-systems/15-happiness-and-morale.md). In code: `src/systems/sorties/loot.ts` (takings laid down, cages, what of ours is taken), `lacks.ts` (what the hall lacks), `road.ts` `comeHome`, `src/ui/sorties/send-words.ts` (the lines of the send screen), `src/app/pocket-party.ts` `handsKept`.

Tests: `test/unit/sorties/t1650-loot.test.ts`, `test/unit/morale/morale.test.ts`.

## What a cave is worth

799 halls on 6 worlds, 7 dwarves and 2 mules who take by worth for weight, in marks:

| | 10 % | 25 % | middle | 75 % | 90 % |
|---|---|---|---|---|---|
| Days to the nearest | 2 | 3 | 5 | 8 | 10 |
| The nearest holds, before | 16 | 29 | 66 | 196 | 512 |
| The nearest holds, now | 135 | 242 | 505 | 838 | 1480 |
| They bring from it, before | 16 | 29 | 64 | 193 | 477 |
| They bring from it, now | 110 | 196 | 410 | 789 | 1398 |
| Best of the nearest three, now | 223 | 353 | 626 | 965 | 1906 |
| A dwarf a day, before | 0.1 | 0.3 | 0.6 | 1.6 | 3.5 |
| A dwarf a day, now | 0.8 | 1.6 | 3.4 | 6.5 | 13.1 |

Work at home makes 3 to 7 a dwarf a day; a caravan brings about 2,500 that must be paid for. Of the halls whose own rock lacks a thing, those with a cave in reach that has it: flux 76 to 77 %, brimstone 3 to 51, salt 0 to 61, zinc 0 to 29, platinum 0 to 12, rubies 1 to 19, sapphires 21 to 28, diamonds 11 to 33, lead 0 to 3.

## Does being away do harm?

Nothing beyond the fighters who are missing. The save 05-ravens, a goblin raid of 25 on day 250, eight starts each. Six of the best squad taken out of the game with nothing of 27 in play: 7, 7, 15, 28 and four times 45 dead of the 45 at home. The same six sent on a raid: 1, 1, 34 and five times 45. With nobody sent 4 died; with either of the other squads sent, none.

The warning was too weak. The ravens now refuse the order, the send screen says how many soldiers stay and when more than half of the hall's fighting skill goes, and a party that is due comes in when the enemy is still over half a day off.

## Changed from the design

- `CARRY_DWARF` is 10, not 6: one boulder, or three bars.
- Hands are kept free for what the order names while the miner still breaks it out. Without it the others were full of bones before he had the first piece, and a miner was of no use for the very thing he was taken for.
- Traders name the good the hall lacks, where a place in their talk has it.
- A raid that slips out or turns back with goods brings what is ours as well, as far as there is room.
- Thoughts: eight, of the road, the gate, the table and the bed.

## Left for others

- A cave that is held again has the goods that were left in it, and no new ones.
- The thoughts of nights slept out, of being carried home, of hearing the tale, and of a friend who is held are not built.
- The viewer of a tale says "1 of 1 bears left".
