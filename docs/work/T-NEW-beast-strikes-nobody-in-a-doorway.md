# T-NEW — A great beast never strikes a dwarf who stands in a doorway

**Source:** [play-test 38](../../reports/audits/2026-12-24-playtest-38.md), finding 1 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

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
