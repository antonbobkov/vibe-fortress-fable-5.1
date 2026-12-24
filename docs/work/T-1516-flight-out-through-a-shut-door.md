# T-1516 — A frightened dwarf in a dead end behind a shut door runs out through it, toward the foe

**Source:** the unquiet dead's fight measurements (`reports/audits/2026-12-23-unquiet-dead-fights.md`), seen in a test of the shut door · **Severity:** moderate — the one safe place is left for the danger, and the site screen now says that a shut door stops the dead · **Size:** S to M · **Needs:** nothing · **Status:** open

## Why

A dwarf stood in a room with one door, shut, and the revenant outside it. The dead cannot open a door. The dwarf took fright, had nowhere to run inside the room, and fled through its own door into him. Seen once, in a test hall; how often it happens in a fortress is not known.

## What to do

Find where a flight picks its goal (10 and 16 § Fleeing), and let a dwarf stay where the foe cannot come at it: behind a door that the foe can neither open nor is breaking. A foe that breaks or picks doors is no such case, and a door already giving way is none either. Look at the shelter rule of the alert (T-1498) and at `hostileReaches`, which already answers whether a hostile can come at a tile.

## Spec

- `docs/02-systems/16-combat.md` § Fleeing and morale in combat; `docs/02-systems/10-dwarves.md` where the flight is described.

## Tests

- A dwarf in a room with a shut door, a restless dead or the revenant outside: it does not leave the room.
- The same with a raider that breaks the door: it leaves by another way when there is one.
