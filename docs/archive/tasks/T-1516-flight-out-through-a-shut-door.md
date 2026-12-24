# T-1516 — A frightened dwarf in a dead end behind a shut door runs out through it, toward the foe

**Closed:** 2026-12-23, in cdcce4ce4.

**Source:** the unquiet dead's fight measurements (`reports/audits/2026-12-23-unquiet-dead-fights.md`), seen in a test of the shut door · **Severity:** moderate — the one safe place is left for the danger, and the site screen now says that a shut door stops the dead · **Size:** S to M · **Needs:** nothing · **Status:** done on `t-fix-flight-door`

## Why

A dwarf stood in a room with one door, shut, and the revenant outside it. The dead cannot open a door. The dwarf took fright, had nowhere to run inside the room, and fled through its own door into him. Seen once, in a test hall; how often it happens in a fortress is not known.

## What to do

Find where a flight picks its goal (10 and 16 § Fleeing), and let a dwarf stay where the foe cannot come at it: behind a door that the foe can neither open nor is breaking. A foe that breaks or picks doors is no such case, and a door already giving way is none either. Look at the shelter rule of the alert (T-1498) and at `hostileReaches`, which already answers whether a hostile can come at a tile.

## Decision

- Cause: the threat scan asks 22's connectivity labels, which take a shut door that is not locked for a way, so the dead outside frighten the dwarf inside; and the flight search uses the dwarf's own steps, for which the door is open, and prefers the hearth hall, wherever it lies.
- The scan is left as it is: a dwarf with no fright would take a job outside and walk out to the foe. The flight changes: a civilian kept from every hostile near it by a shut door flees only inside, and with no farther tile it hides (10 § Behavior selection, *Shut away from the foe*).
- A locked door needed nothing: the labels part the two, and the dwarf cannot run out through it.
- Hunger: a critical need is served from inside first, and else outside, past the foe.
- Not touched: a room of more than `CIVILIAN_FLEE_NODE_LIMIT` tiles is not found to be shut, and the dwarf flees as before; and a dwarf in a shut room deep enough to be out of `THREAT_RADIUS` may take a job elsewhere whose way leads past the foe, as any dwarf that remembers a hostile may.

## Spec

- `docs/02-systems/16-combat.md` § Fleeing and morale in combat; `docs/02-systems/10-dwarves.md` where the flight is described.

## Tests

- A dwarf in a room with a shut door, a restless dead or the revenant outside: it does not leave the room.
- The same with a raider that breaks the door: it leaves by another way when there is one.
- `test/unit/dwarves/t1516-stays-behind-a-shut-door.test.ts`; `test/unit/threats/t1495-restless-leash.test.ts` no longer holds its dwarf in place.
