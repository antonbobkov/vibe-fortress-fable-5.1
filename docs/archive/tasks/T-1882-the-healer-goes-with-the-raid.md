# T-1882 — The hall's best healer leaves with a raid, and nobody says so

**Closed:** 2026-12-30.

**Source:** [play-test 66](../../../reports/audits/2026-12-30-playtest-66.md), finding 3 · **Kind:** words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

Spring 1 of Year 4: the send screen put the hall's better medic in the raid's "Medic" row by itself, and I sent it. Two days later an ambush was fought in the open at home. Three dwarves bled to death in the field, and three more in the night after it, with the lesser medic at work.

The screen says much of what the hall gives up: "More than half of the hall's fighting skill goes with them", "5 soldiers stay". Of the healer it says nothing.

**Proposed:** a line beside those, when who goes is the hall's best at healing and at least two levels above the best who stays: something like "Kari is our best healer. At home the wounded will have Otta, a novice." The same for a hall that is left with none. The row could also offer the second best first; I would rather it told me.

**Check:** `out/t-playtest-66-saves/s23-wi28-winter-end` (the day before), `s24-sp3-ambush` (what followed). A unit test on the send screen's lines.

## What was done

In "How it may go" of the send screen, in the alert colour, above how many soldiers stay: "Kari Wolfvein is our best healer. At home the wounded will have Baldr Grimvein, a dabbling healer." It stands there when who goes is the hall's best at medicine and at least two levels above the best who stays (`healerGoesText`, `src/ui/sorties/send-words.ts`). A hall left with no healer at all has its own older line. The "Medic" row still offers the best first.

Two small things of the same screen, from finding 7 of the play-test:

- With the passes closed the line under the place's name says so first: "Not before spring: they would be on the road in winter. 7 days out, 1 day there, 7 days home."
- `[Enter]` on an order that cannot go answers at the foot in red, until the order is changed: "They cannot be sent yet. They would be on the road in winter. The passes are closed until spring."

## Progress

- [x] The lines, with tests in `test/unit/sorties/send-says.test.ts`; each fails without its mend.
- [x] `menus-and-world.md` § Sending a raid.
- [x] Played on `s23` (the healer) and `s18` (winter, `[Enter]`).

**Gates.** CI run 52800012077 on 11270762a, green; e2e: 70 passed. No golden and no world hash changed.
