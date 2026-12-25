# T-1585 — A great beast never strikes a dwarf who stands in a doorway

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 1 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

Wolfgate, Year 3, the black hound's second night. It sat before the north door. Two soldiers on a kill order stood on the door's own tile and struck it for six hours. Over three nights 38 blows landed on it and it gave none back, though its state said that it had been struck. It came back at the third dusk half dead, was cut down in an hour, and nobody had a scratch.

The same hound killed the hunter it had marked in three hours, when I sent him out to it.

## Why

A beast that walks is of the class `large`, and any door, open or shut, blocks `large` on its tile. `fight` in `src/systems/threats/beasts.ts` asks `findCombatTarget` for a target it can reach (`requireReachable` true), so a dwarf on a door's tile is no target. Asked in that save, the door's tile is reachable for `walker` and not for `large`; the hound's target was 0 the whole time.

By reading, this holds for the giant, the boar, the root, the wyrm and the troll too. Trollkin, trolls and mammoths are `large` as well: look whether they have it.

## What to do

A beast that has been struck fights whoever is within reach of its blow, on a door's tile too. It need not be able to stand there.

## How to reproduce

Load `out/t-playtest-38-saves/H5-door.deepholm` (outside the repository), run six hours and look at the hound and the two soldiers in the doorway.

## Done when

A test: a beast beside an unlocked door, a soldier on the door's tile who strikes it, and the beast strikes back. Then measure the fights at a gate again; they have been too cheap.

## Decision

Built: a blow needs reach, not room to stand (`strikeTile`, `src/systems/combat/threats.ts`; 16 § Targeting). `test/unit/threats/beasts-at-the-door.test.ts`.

- For all of the class `large`, trollkin included, and for the wolves and the dead whom no door lets in: each comes up before the doorway and strikes whoever stands in it.
- None walks through a door that it did not before, and with a shut door between nobody is reached.
- The arenas of T-1571 and T-1572 fought in the open, three tiles before the door. Measured again at the door (18 § Great beasts, the second table): old root, the wyrm and the hound cost up to twice as much there, the rest the same. Five trained in iron still win, at one to two dead, so nothing was retuned.
